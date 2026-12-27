// Uploaded PDFs. The text is pulled out with unpdf and split into numbered lines, so checks can quote a line and the
// quote check still works; the PDF itself is kept too and sent to Claude with the text, so it can read the layout.
// A small Haiku call reads who the document is from, what kind it is and its purchase order (heuristics in mock mode).
import { generateText, Output } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { llmMode, liveModel } from '@/lib/ai/models';

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel's request limit is 4.5 MB
const MAX_PAGES = 20;
const MAX_LINES = 400;

export type UploadedDoc = { id: string; fileName: string; kind: string; vendorKind: string | null; uploaded: true };
type Line = [number, string, string];

export class UploadError extends Error {}

/** The PDF's text, page by page. */
export async function pdfPages(bytes: Uint8Array) {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  if (pdf.numPages > MAX_PAGES) throw new UploadError(`This PDF has ${pdf.numPages} pages. Tend reads up to ${MAX_PAGES}.`);
  const { text } = await extractText(pdf, { mergePages: false });
  return text as string[];
}

/** Numbered lines: one per non-empty text line, labelled with its page. */
export function toLines(pages: string[]): Line[] {
  const out: Line[] = [];
  pages.forEach((page, i) => {
    for (const raw of page.split(/\r?\n/)) {
      const x = raw.replace(/\s+/g, ' ').trim();
      if (x) out.push([out.length + 1, `Page ${i + 1}`, x]);
    }
  });
  return out.slice(0, MAX_LINES);
}

const Meta = z.object({
  kind: z.enum(['statement', 'corporate_action', 'other']),
  vendor: z.string().describe('The custodian, broker or bank that issued the document'),
  po: z.string().nullable().describe('The account the statement is for, if printed, e.g. Fund A USD cash account'),
  vendorKind: z.string().nullable().describe('What the issuer is, in two or three words, e.g. prime broker'),
});
type Meta = z.infer<typeof Meta>;

/** Without a model: the account by pattern, the kind by keywords, the issuer from the first line or the file name. */
export function guessMeta(lines: Line[], fileName: string): Meta {
  const text = lines.map((l) => l[2]).join('\n');
  const po = /\bFund [A-Z] [A-Z]{3} cash account\b/.exec(text)?.[0] ?? null;
  const kind = /corporate action|stock split|dividend notice/i.test(text) ? 'corporate_action' : /statement|opening balance|closing balance/i.test(text) ? 'statement' : 'other';
  const first = lines.find((l) => !/^(cash )?statement\b|^corporate action\b|^page\b/i.test(l[2]))?.[2];
  const vendor = (first && first.length <= 60 ? first : fileName.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ')).trim();
  return { kind, vendor, po, vendorKind: null };
}

async function readMeta(lines: Line[], fileName: string): Promise<Meta> {
  if (llmMode() !== 'live') return guessMeta(lines, fileName);
  try {
    const res = await generateText({
      model: liveModel('fast'),
      telemetry: { isEnabled: true, functionId: 'read-upload' },
      system: 'You read the first part of a business document and say what it is. Answer only from the text.',
      prompt: lines.slice(0, 60).map(([n, h, x]) => `${n}. ${h}: ${x}`).join('\n'),
      output: Output.object({ schema: Meta }),
    });
    return res.output;
  } catch {
    return guessMeta(lines, fileName);
  }
}

const cleanName = (n: string) => (n.replace(/[^\w .()-]+/g, '').trim() || 'document').slice(0, 80).replace(/(\.pdf)?$/i, '.pdf');

/** Save an uploaded PDF as a document for this person. Throws UploadError with a message for the person. */
export async function saveUpload(db: Db, personaId: string, f: { name: string; bytes: Uint8Array }): Promise<UploadedDoc> {
  if (!f.bytes.length) throw new UploadError('That file is empty.');
  if (f.bytes.length > MAX_UPLOAD_BYTES) throw new UploadError('That PDF is over 4 MB. Try a smaller file.');
  if (Buffer.from(f.bytes.subarray(0, 5)).toString('latin1') !== '%PDF-') throw new UploadError('That isn\u2019t a PDF. Tend reads PDF files.');
  let pages: string[];
  try { pages = await pdfPages(f.bytes); } catch (e) {
    if (e instanceof UploadError) throw e;
    throw new UploadError('Tend couldn\u2019t open that PDF. It may be password-protected or damaged.');
  }
  const lines = toLines(pages);
  if (lines.length < 3) throw new UploadError('This PDF has no text to read (it may be a scan). Tend reads PDFs with selectable text for now.');
  const fileName = cleanName(f.name);
  const meta = await readMeta(lines, fileName);
  const kind = meta.kind === 'other' ? 'statement' : meta.kind;
  const id = `up-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(t.documents).values({
    id, kind, fileName, who: meta.vendor.slice(0, 60), vendorKind: meta.vendorKind, po: meta.po,
    title: `${meta.vendor} ${kind === 'corporate_action' ? 'corporate action' : kind}`.slice(0, 80), lines, checks: [], couldnt: [],
    personaId, fileData: Buffer.from(f.bytes).toString('base64'), mediaType: 'application/pdf',
  });
  return { id, fileName, kind, vendorKind: meta.vendorKind, uploaded: true };
}

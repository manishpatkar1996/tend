// Draft a workflow from the team's procedure document (SOP): trigger, inputs, ordered steps with the checkpoint at
// the end, and questions for anything the SOP leaves vague (spec section 6). Haiku in live mode; rules in mock mode.
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { llmMode, liveModel } from '@/lib/ai/models';

export type SopDraft = { name: string; description: string; steps: { name: string; kind: 'tend' | 'gap' | 'you'; description: string }[]; inputs: string[]; questions: string[] };

const Schema = z.object({
  name: z.string().describe('Short workflow name, sentence case'),
  description: z.string().describe('What starts it and what it produces, one sentence'),
  steps: z.array(z.object({ name: z.string(), kind: z.enum(['tend', 'gap', 'you']).describe('you for anything that sends, approves, pays or needs a person; gap for work a skill would do'), description: z.string() })),
  inputs: z.array(z.string()),
  questions: z.array(z.string()).describe('Anything vague in the SOP, as a short question, e.g. an unstated threshold'),
});

export { SAMPLE_SOP } from './sop-sample';

const HUMAN = /\b(approve|send|reply|pay|update the instruction list|confirm|sign)\b/i;
const VAGUE = /\b(large|significant|as needed|promptly|appropriate)\b/i;

export function draftFromSopRules(text: string): SopDraft {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const title = (lines.find((l) => !/^\d+[.)]/.test(l)) ?? 'New workflow').replace(/\s*\(.*\)\s*$/, '').slice(0, 60);
  const numbered = lines.filter((l) => /^\d+[.)]/.test(l)).map((l) => l.replace(/^\d+[.)]\s*/, ''));
  const steps: SopDraft['steps'] = [{ name: 'Gather the inputs', kind: 'tend', description: 'Collects what the steps need, and stops if something required is missing' }];
  const questions: string[] = [];
  for (const l of numbered.slice(1)) {
    const name = l.replace(/\.$/, '').split(/[,;:] /)[0].slice(0, 70);
    steps.push({ name: name.charAt(0).toUpperCase() + name.slice(1), kind: HUMAN.test(l) ? 'you' : 'gap', description: l });
    const v = VAGUE.exec(l);
    if (v) questions.push(`Your procedure says \u201c${v[0].toLowerCase()}\u201d in step ${numbered.indexOf(l) + 1}. Above what amount?`);
  }
  // One checkpoint, at the end, for now: anything a person does moves after Tend's steps.
  const ordered = [...steps.filter((s) => s.kind !== 'you'), ...steps.filter((s) => s.kind === 'you')];
  ordered.splice(ordered.findIndex((s) => s.kind === 'you') === -1 ? ordered.length : ordered.findIndex((s) => s.kind === 'you'), 0, { name: 'You review everything', kind: 'you', description: 'The one checkpoint, at the end, for now' });
  const inputs = [numbered[0] ? /letter/i.test(numbered[0]) ? 'Broker letter' : 'The document that starts it' : 'The document that starts it', ...(/instruction list/i.test(text) ? ['Settlement instruction list'] : [])];
  return { name: title, description: numbered[0] ?? 'Drafted from your procedure', steps: ordered, inputs, questions };
}

export async function draftFromSop(text: string): Promise<SopDraft> {
  const clean = text.slice(0, 8000);
  if (llmMode() !== 'live') return draftFromSopRules(clean);
  try {
    const res = await generateText({ model: liveModel('fast'), telemetry: { isEnabled: true, functionId: 'sop-draft' }, system: 'Turn an operations procedure into a workflow draft. Steps in order. Tend never sends, approves or pays: those are steps for a person. Put the person\u2019s checks at the end. List anything vague as a question.', prompt: clean, output: Output.object({ schema: Schema }) });
    return res.output;
  } catch {
    return draftFromSopRules(clean);
  }
}

// Read-only tools the chat model can call. Each one looks something up in the demo's fixture connectors
// (Coupa purchase orders, the vendor list, ERP payments, past runs, skills). None of them can change anything.
import { desc, eq, ilike, or } from 'drizzle-orm';
import { tool } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { PAYMENTS } from '@/lib/skills/fixtures';

export function readOnlyTools(db: Db, personaId: string) {
  return {
    lookupPurchaseOrder: tool({
      description: 'Look up a purchase order in Coupa by its number, e.g. PO-22817. Returns the vendor, what it covers, the amount left and the cost center.',
      inputSchema: z.object({ po: z.string() }),
      execute: async ({ po }) => (await db.select().from(t.purchaseOrders).where(eq(t.purchaseOrders.id, po.trim().toUpperCase())))[0] ?? { error: `No purchase order ${po}` },
    }),
    lookupVendor: tool({
      description: 'Look up a vendor in the vendor list by name. Returns whether it is approved and the last four digits of the bank account on file.',
      inputSchema: z.object({ name: z.string() }),
      execute: async ({ name }) => {
        const rows = await db.select().from(t.vendors).where(ilike(t.vendors.name, `%${name.split(' ')[0]}%`));
        return rows.length ? rows : { error: `No vendor matching ${name}` };
      },
    }),
    lookupPayment: tool({
      description: 'Look up whether an invoice has been paid, by invoice number (e.g. KS-1022) or vendor name. Returns the payment date, amount and bank reference.',
      inputSchema: z.object({ invoiceOrVendor: z.string() }),
      execute: async ({ invoiceOrVendor }) => {
        const q = invoiceOrVendor.toLowerCase();
        const hits = PAYMENTS.filter((p) => p.invoice.toLowerCase() === q || p.vendor.toLowerCase().includes(q.split(' ')[0]));
        return hits.length ? hits : { result: `No payment found for ${invoiceOrVendor}` };
      },
    }),
    recentRuns: tool({
      description: 'List this person\u2019s recent workflow runs, newest first, optionally only those whose title mentions a vendor. Returns the title, status and outcome.',
      inputSchema: z.object({ vendor: z.string().optional() }),
      execute: async ({ vendor }) => {
        const rows = await db.select({ title: t.runs.title, status: t.runs.status, outcome: t.runs.outcome, when: t.runs.whenLabel, summary: t.runs.summary })
          .from(t.runs).where(eq(t.runs.personaId, personaId)).orderBy(desc(t.runs.id)).limit(20);
        return (vendor ? rows.filter((r) => r.title.toLowerCase().includes(vendor.toLowerCase().split(' ')[0])) : rows).slice(0, 8);
      },
    }),
    readSkill: tool({
      description: 'Read a skill\u2019s current instructions (SKILL.md) and what changed in each version, by skill name or id.',
      inputSchema: z.object({ skill: z.string() }),
      execute: async ({ skill }) => {
        const [k] = await db.select().from(t.skills).where(or(eq(t.skills.id, skill), ilike(t.skills.name, `%${skill}%`)));
        if (!k) return { error: `No skill matching ${skill}` };
        const versions = await db.select().from(t.skillVersions).where(eq(t.skillVersions.skillId, k.id)).orderBy(desc(t.skillVersions.version));
        const body = versions.find((v) => v.version === k.liveVersion)?.body ?? versions.find((v) => v.body)?.body ?? null;
        return { name: k.name, liveVersion: `v1.${k.liveVersion}`, body, history: versions.map((v) => ({ version: `v1.${v.version}`, change: v.change, status: v.status, check: v.check })) };
      },
    }),
  };
}

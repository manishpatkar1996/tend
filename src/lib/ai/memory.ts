// Long-term memory for each person's twin, on Mem0 (hosted). With MEM0_API_KEY set, chat turns and review decisions
// are sent to Mem0, which extracts short memories; before a reply or a skill step, the memories relevant to the
// question are looked up and added to the prompt. Without the key (tests, CI, local), a small in-process store
// with the same interface stands in, so nothing leaves the machine.
//
// What Mem0 sees: the person's words and Tend's answers, with account numbers and amounts removed first.
// It never decides anything: skill and workflow changes still go through Things to improve and an Accept.
import MemoryClient from 'mem0ai';

export type Remembered = { id: string; text: string; createdAt: string | null; score?: number; categories?: string[] };
export type Turn = { role: 'user' | 'assistant'; content: string };

export interface MemoryStore {
  kind: 'mem0' | 'local';
  add(personaId: string, turns: Turn[], metadata?: Record<string, unknown>): Promise<void>;
  /** Save one fact as written, when the person asks Tend to remember it (no extraction). */
  addFact(personaId: string, fact: string): Promise<void>;
  search(personaId: string, query: string, topK?: number): Promise<Remembered[]>;
  list(personaId: string): Promise<Remembered[]>;
  remove(id: string): Promise<void>;
  reset(personaIds: string[]): Promise<void>;
}

/** Memories are filed per person; the prefix keeps the demo's users apart from anything else in the Mem0 project. */
export const memoryUserId = (personaId: string) => `tend-${personaId}`;
const AGENT = 'tend-twin';

/** Remove account numbers and amounts before a turn leaves for Mem0. Names stay: the demo's people and counterparties are made up. */
export function scrubForMemory(text: string) {
  return text.replace(/\$\s?\d{1,3}(?:,\d{3})+(?:\.\d+)?|\$\s?\d+(?:\.\d+)?/g, 'an amount').replace(/\b(account|acct)\s*(ending|no\.?|number)?\s*\d{3,}\b/gi, 'an account');
}

/** What Mem0 should keep: durable facts about how this person works, not the content of one statement. */
const INSTRUCTIONS = 'Remember durable facts about how this reconciliation analyst works: preferences, who approves what, custodian contacts and habits, recurring rules they state. Do not store statement amounts, account numbers or one-off findings from a single invoice.';

const toRemembered = (m: { id: string; memory?: string; data?: { memory: string } | null; createdAt?: Date | string; created_at?: string; score?: number; categories?: string[] }): Remembered => ({
  id: m.id,
  text: m.memory ?? m.data?.memory ?? '',
  createdAt: m.createdAt ? String(m.createdAt) : m.created_at ?? null,
  score: m.score,
  categories: m.categories,
});

class Mem0Store implements MemoryStore {
  kind = 'mem0' as const;
  private client: MemoryClient;
  constructor(apiKey: string) { this.client = new MemoryClient({ apiKey }); }
  async add(personaId: string, turns: Turn[], metadata: Record<string, unknown> = {}) {
    const messages = turns.filter((t) => t.content.trim()).map((t) => ({ role: t.role, content: scrubForMemory(t.content).slice(0, 4000) }));
    if (!messages.length) return;
    await this.client.add(messages, { userId: memoryUserId(personaId), agentId: AGENT, metadata: { app: 'tend', ...metadata }, customInstructions: INSTRUCTIONS });
  }
  async addFact(personaId: string, fact: string) {
    await this.client.add([{ role: 'user', content: scrubForMemory(fact).slice(0, 500) }], { userId: memoryUserId(personaId), agentId: AGENT, metadata: { app: 'tend', kind: 'remember' }, infer: false });
  }
  async search(personaId: string, query: string, topK = 5) {
    const r = await this.client.search(query, { filters: { user_id: memoryUserId(personaId) }, topK });
    return (r.results ?? []).map(toRemembered).filter((m) => m.text);
  }
  async list(personaId: string) {
    const r = await this.client.getAll({ filters: { user_id: memoryUserId(personaId) }, pageSize: 50 });
    return (r.results ?? []).map(toRemembered).filter((m) => m.text);
  }
  async remove(id: string) { await this.client.delete(id); }
  async reset(personaIds: string[]) { for (const p of personaIds) await this.client.deleteAll({ userId: memoryUserId(p) }); }
}

/** Stand-in for tests and local runs: keeps the person's own sentences, finds them by shared words. */
export class LocalStore implements MemoryStore {
  kind = 'local' as const;
  private rows: (Remembered & { personaId: string })[] = [];
  async add(personaId: string, turns: Turn[]) {
    for (const t of turns) {
      if (t.role !== 'user') continue;
      const text = scrubForMemory(t.content).trim();
      if (text.length < 12 || /^\(|^check this|^can you summar/i.test(text)) continue;
      this.rows.push({ id: `local-${this.rows.length + 1}`, personaId, text, createdAt: new Date().toISOString() });
    }
  }
  async addFact(personaId: string, fact: string) {
    this.rows.push({ id: `local-${this.rows.length + 1}`, personaId, text: scrubForMemory(fact).trim(), createdAt: new Date().toISOString() });
  }
  async search(personaId: string, query: string, topK = 5) {
    const words = new Set(query.toLowerCase().match(/[a-z]{4,}/g) ?? []);
    return this.rows.filter((r) => r.personaId === personaId)
      .map((r) => ({ ...r, score: (r.text.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => words.has(w)).length }))
      .filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, topK);
  }
  async list(personaId: string) { return this.rows.filter((r) => r.personaId === personaId); }
  async remove(id: string) { this.rows = this.rows.filter((r) => r.id !== id); }
  async reset(personaIds: string[]) { this.rows = this.rows.filter((r) => !personaIds.includes(r.personaId)); }
}

const g = globalThis as unknown as { __tendMemory?: MemoryStore };
export const memoryMode = (): 'mem0' | 'local' => ((process.env.MEM0_API_KEY ?? '').trim() ? 'mem0' : 'local');

/** The memory store for this server: Mem0 with a key, the local stand-in otherwise. */
export function memory(): MemoryStore {
  if (!g.__tendMemory) g.__tendMemory = memoryMode() === 'mem0' ? new Mem0Store((process.env.MEM0_API_KEY ?? '').trim()) : new LocalStore();
  return g.__tendMemory;
}

/** Tests swap the store. */
export function setMemoryStore(s: MemoryStore | undefined) { g.__tendMemory = s; }

/** Memory must never break a reply: any failure is logged and treated as "nothing remembered". */
export async function safely<T>(what: string, f: () => Promise<T>, fallback: T, log?: (e: string) => Promise<unknown>): Promise<T> {
  try {
    return await Promise.race([f(), new Promise<T>((_, rej) => setTimeout(() => rej(new Error('Mem0 took longer than 6 seconds')), 6000))]);
  } catch (e) {
    const msg = `${what}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300);
    await log?.(msg).catch(() => undefined);
    return fallback;
  }
}

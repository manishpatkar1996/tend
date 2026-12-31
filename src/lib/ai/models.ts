// Model provider switch. LLM_MODE=live (with ANTHROPIC_API_KEY) uses Anthropic; anything else uses mock models
// that return fixture output through the same AI SDK calls, so the code path is identical in tests and CI.
import { anthropic } from '@ai-sdk/anthropic';
import { MockLanguageModelV4 } from 'ai/test';
import { simulateReadableStream, type LanguageModel } from 'ai';

export const MODEL_IDS = { skill: 'claude-sonnet-5-5', fast: 'claude-haiku-5-5' } as const;
export type ModelRole = keyof typeof MODEL_IDS;

/** List prices in USD per million tokens (Claude API, checked 26 Dec 2026; Haiku 5.5 for prompts up to 100K tokens). */
export const PRICES: Record<ModelRole, { input: number; output: number }> = { skill: { input: 2, output: 10 }, fast: { input: 0.1, output: 0.5 } };
export function costOf(role: ModelRole, usage: { inputTokens?: number; outputTokens?: number } | undefined) {
  if (!usage) return null;
  const p = PRICES[role];
  return ((usage.inputTokens ?? 0) * p.input + (usage.outputTokens ?? 0) * p.output) / 1_000_000;
}
export { money } from '@/lib/format';

export const llmMode = (): 'live' | 'mock' => (process.env.LLM_MODE === 'live' && process.env.ANTHROPIC_API_KEY ? 'live' : 'mock');

export function liveModel(role: ModelRole): LanguageModel {
  return anthropic(MODEL_IDS[role]);
}

const usage = (inp: number, out: number) => ({
  inputTokens: { total: inp, noCache: inp, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: out, text: out, reasoning: undefined },
});

/** Mock streaming: the text in word-sized pieces, a little apart, so the chat shows a reply being written. */
const MOCK_CHUNK_MS = Number(process.env.MOCK_STREAM_MS ?? 14);
function textChunks(text: string) {
  const words = text.match(/\S+\s*/g) ?? [text];
  return [{ type: 'text-start' as const, id: 't' }, ...words.map((w) => ({ type: 'text-delta' as const, id: 't', delta: w })), { type: 'text-end' as const, id: 't' }];
}
const finish = (reason: 'stop' | 'tool-calls', u: ReturnType<typeof usage>) => ({ type: 'finish' as const, finishReason: { unified: reason, raw: undefined }, usage: u });

/** A mock model that answers every call with this text (JSON for structured output), generated or streamed. */
export function mockModel(text: string): LanguageModel {
  const u = usage(Math.round(text.length / 2), Math.round(text.length / 4));
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text }],
      finishReason: { unified: 'stop', raw: undefined },
      usage: u,
      warnings: [],
    }),
    doStream: async () => ({ stream: simulateReadableStream({ chunks: [...textChunks(text), finish('stop', u)], initialDelayInMs: MOCK_CHUNK_MS * 8, chunkDelayInMs: MOCK_CHUNK_MS }) }),
  }) as unknown as LanguageModel;
}

/** A mock model that fails the way an overloaded live model does, so tests can see a failed reply and Ask again. */
export function mockFailingModel(message = 'Overloaded'): LanguageModel {
  const fail = async () => { throw new Error(message); };
  return new MockLanguageModelV4({ doGenerate: fail, doStream: fail }) as unknown as LanguageModel;
}

/** A mock model that first calls tools, then answers with this text (mock mode's remember and forget). */
export function mockToolModel(calls: { toolName: string; input: unknown }[], text: string): LanguageModel {
  const u = usage(200, 40);
  const toolParts = calls.map((c, i) => ({ type: 'tool-call' as const, toolCallId: `mock-${i}`, toolName: c.toolName, input: JSON.stringify(c.input) }));
  return new MockLanguageModelV4({
    doStream: [
      { stream: simulateReadableStream({ chunks: [...toolParts, finish('tool-calls', u)], initialDelayInMs: MOCK_CHUNK_MS * 8, chunkDelayInMs: MOCK_CHUNK_MS }) },
      { stream: simulateReadableStream({ chunks: [...textChunks(text), finish('stop', u)], initialDelayInMs: MOCK_CHUNK_MS * 4, chunkDelayInMs: MOCK_CHUNK_MS }) },
    ],
    doGenerate: [
      { content: calls.map((c, i) => ({ type: 'tool-call' as const, toolCallId: `mock-${i}`, toolName: c.toolName, input: JSON.stringify(c.input) })), finishReason: { unified: 'tool-calls', raw: undefined }, usage: u, warnings: [] },
      { content: [{ type: 'text', text }], finishReason: { unified: 'stop', raw: undefined }, usage: u, warnings: [] },
    ],
  }) as unknown as LanguageModel;
}

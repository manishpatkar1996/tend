// Model provider switch. LLM_MODE=live (with ANTHROPIC_API_KEY) uses Anthropic; anything else uses mock models
// that return fixture output through the same AI SDK calls, so the code path is identical in tests and CI.
import { anthropic } from '@ai-sdk/anthropic';
import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModel } from 'ai';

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

/** A mock model that answers every call with this text (JSON for structured output). */
export function mockModel(text: string): LanguageModel {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text }],
      finishReason: { unified: 'stop', raw: undefined },
      usage: usage(Math.round(text.length / 2), Math.round(text.length / 4)),
      warnings: [],
    }),
  }) as unknown as LanguageModel;
}

/** A mock model that first calls tools, then answers with this text (mock mode's remember and forget). */
export function mockToolModel(calls: { toolName: string; input: unknown }[], text: string): LanguageModel {
  const u = usage(200, 40);
  return new MockLanguageModelV4({
    doGenerate: [
      { content: calls.map((c, i) => ({ type: 'tool-call' as const, toolCallId: `mock-${i}`, toolName: c.toolName, input: JSON.stringify(c.input) })), finishReason: { unified: 'tool-calls', raw: undefined }, usage: u, warnings: [] },
      { content: [{ type: 'text', text }], finishReason: { unified: 'stop', raw: undefined }, usage: u, warnings: [] },
    ],
  }) as unknown as LanguageModel;
}

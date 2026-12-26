// Model provider switch. LLM_MODE=live (with ANTHROPIC_API_KEY) uses Anthropic; anything else uses mock models
// that return fixture output through the same AI SDK calls, so the code path is identical in tests and CI.
import { anthropic } from '@ai-sdk/anthropic';
import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModel } from 'ai';

export const MODEL_IDS = { skill: 'claude-sonnet-5-5', fast: 'claude-haiku-5-5' } as const;
export type ModelRole = keyof typeof MODEL_IDS;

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

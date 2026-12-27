import { afterEach, describe, expect, it } from 'vitest';
import { arizeHeaders, startTracing, tracingMode, tracingProject } from '@/lib/ai/tracing';

const keep = { ...process.env };
afterEach(() => { process.env = { ...keep }; });

describe('tracing', () => {
  it('is off without both Arize keys, so tests and CI never send spans', async () => {
    delete process.env.ARIZE_SPACE_ID; delete process.env.ARIZE_API_KEY;
    expect(tracingMode()).toBe('off');
    expect(await startTracing()).toBe(false);
    process.env.ARIZE_SPACE_ID = 's';
    expect(tracingMode()).toBe('off');
  });
  it('is on with both keys, and the project name defaults to tend', () => {
    process.env.ARIZE_SPACE_ID = 's'; process.env.ARIZE_API_KEY = 'k'; delete process.env.ARIZE_PROJECT_NAME;
    expect(tracingMode()).toBe('arize');
    expect(tracingProject()).toBe('tend');
  });
  it('sends the keys in the headers Arize reads, trimmed', () => {
    process.env.ARIZE_SPACE_ID = ' space \n'; process.env.ARIZE_API_KEY = 'key\n';
    expect(arizeHeaders()).toEqual({ authorization: 'Bearer key', space_id: 'space', api_key: 'key', 'arize-space-id': 'space', 'arize-api-key': 'key', 'arize-interface': 'otel' });
  });
});

import { connection } from 'next/server';
import { generateText } from 'ai';
import { mockModel } from '@/lib/ai/models';
import { ARIZE_ENDPOINT, flushTraces, lastExport, tracingMode, tracingProject } from '@/lib/ai/tracing';

// Behind the password gate. Sends one test span (a mock model, no Anthropic cost), waits for the export,
// and says whether Arize accepted it.
export async function GET() {
  await connection();
  if (tracingMode() === 'off') return Response.json({ tracing: 'off', hint: 'Set ARIZE_SPACE_ID and ARIZE_API_KEY in Vercel, then redeploy.' });
  await generateText({ model: mockModel('Tracing check from Tend.'), telemetry: { isEnabled: true, functionId: 'trace-check' }, prompt: 'Say hello to Arize.' });
  await flushTraces();
  const last = lastExport();
  const space = (process.env.ARIZE_SPACE_ID ?? '').trim();
  const key = (process.env.ARIZE_API_KEY ?? '').trim();
  return Response.json({
    // Enough to compare with Arize's Settings page without showing the secrets.
    credentials: { spaceIdStartsWith: space.slice(0, 4), spaceIdLength: space.length, apiKeyLength: key.length, quoted: /^["']|["']$/.test(space + key) },
    tracing: 'arize',
    project: tracingProject(),
    endpoint: new URL(ARIZE_ENDPOINT).host,
    lastExport: last,
    result: !last ? 'No span was exported: the telemetry integration did not start on this server.' : last.ok ? `Arize accepted the span. Look for "trace-check" in the ${tracingProject()} project.` : `Arize refused the span: ${last.error}.${/forbidden|unauthori/i.test(String(last.error)) ? ' Check that the API key was created in the same Arize space as the Space ID, and that the account region matches the endpoint (EU accounts set ARIZE_OTLP_ENDPOINT).' : ''}`,
  });
}

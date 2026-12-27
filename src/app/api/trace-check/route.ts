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
  return Response.json({
    tracing: 'arize',
    project: tracingProject(),
    endpoint: new URL(ARIZE_ENDPOINT).host,
    lastExport: last,
    result: !last ? 'No span was exported: the telemetry integration did not start on this server.' : last.ok ? `Arize accepted the span. Look for "trace-check" in the ${tracingProject()} project.` : `Arize refused the span: ${last.error}`,
  });
}

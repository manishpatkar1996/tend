// Tracing to Arize AX. Off unless ARIZE_SPACE_ID and ARIZE_API_KEY are set (Vercel only; never in tests or CI).
// The AI SDK emits a span for every model call and tool call once a telemetry integration is registered;
// the OpenInference processor keeps only those spans and sends them to Arize's OTLP endpoint.
import type { ExportResult } from '@opentelemetry/core';
import type { ReadableSpan, SpanExporter, SpanProcessor } from '@opentelemetry/sdk-trace-base';

// US by default. EU accounts (app.eu-west-1a.arize.com) set ARIZE_OTLP_ENDPOINT=https://otlp.eu-west-1a.arize.com/v1/traces
export const ARIZE_ENDPOINT = (process.env.ARIZE_OTLP_ENDPOINT || 'https://otlp.arize.com/v1/traces').trim();

export const tracingMode = (): 'arize' | 'off' => (process.env.ARIZE_SPACE_ID && process.env.ARIZE_API_KEY ? 'arize' : 'off');
export const tracingProject = () => process.env.ARIZE_PROJECT_NAME || 'tend';
/** Arize's OTLP auth headers. Its docs use both spellings (space_id/api_key and arize-space-id/arize-api-key), so send both.
 *  Values are trimmed, and surrounding quotes removed: a pasted newline or quotes break auth. */
const clean = (v: string | undefined) => (v ?? '').trim().replace(/^["']|["']$/g, '').trim();
export const arizeHeaders = () => {
  const space = clean(process.env.ARIZE_SPACE_ID);
  const key = clean(process.env.ARIZE_API_KEY);
  // Arize's own SDK also sends the key as a standard bearer token, which its newer user and service keys use.
  return { authorization: `Bearer ${key}`, space_id: space, api_key: key, 'arize-space-id': space, 'arize-api-key': key, 'arize-interface': 'otel' };
};

export type LastExport = { at: string; spans: number; ok: boolean; error?: string };
// Shared across bundles (instrumentation and routes are built separately), so kept on globalThis.
const g = globalThis as unknown as { __tendTrace?: { last?: LastExport; processor?: SpanProcessor } };
const state = (g.__tendTrace ??= {});
export const lastExport = () => state.last ?? null;

/** Wraps the OTLP exporter to remember whether Arize accepted the last batch (shown on /api/health). */
function recording(inner: SpanExporter): SpanExporter {
  return {
    export(spans: ReadableSpan[], done: (r: ExportResult) => void) {
      inner.export(spans, (r) => {
        const ok = r.code === 0;
        state.last = { at: new Date().toISOString(), spans: spans.length, ok, ...(ok ? {} : { error: r.error?.message?.slice(0, 200) ?? 'export failed' }) };
        if (!ok) console.error('tracing: export to Arize failed:', state.last.error);
        done(r);
      });
    },
    shutdown: () => inner.shutdown(),
    forceFlush: () => inner.forceFlush?.() ?? Promise.resolve(),
  };
}

/** Sends any spans still queued. A refused export is already recorded in lastExport, so it isn't thrown here. */
export async function flushTraces() { await state.processor?.forceFlush().catch(() => undefined); }

/** Called once per server instance from src/instrumentation.ts. */
export async function startTracing(): Promise<boolean> {
  if (tracingMode() === 'off') return false;
  const [{ registerOTel }, { OTLPTraceExporter }, oi, { OpenTelemetry }, { registerTelemetry }, { SEMRESATTRS_PROJECT_NAME }] = await Promise.all([
    import('@vercel/otel'),
    import('@opentelemetry/exporter-trace-otlp-proto'),
    import('@arizeai/openinference-vercel'),
    import('@ai-sdk/otel'),
    import('ai'),
    import('@arizeai/openinference-semantic-conventions'),
  ]);
  const processor = new oi.OpenInferenceSimpleSpanProcessor({
    exporter: recording(new OTLPTraceExporter({ url: ARIZE_ENDPOINT, headers: arizeHeaders() })),
    spanFilter: oi.isOpenInferenceSpan,
    reparentOrphanedSpans: true,
  });
  state.processor = processor;
  registerOTel({
    serviceName: 'tend',
    attributes: { [SEMRESATTRS_PROJECT_NAME]: tracingProject() }, // Arize routes spans to a project by this, not by serviceName
    spanProcessors: [processor],
  });
  registerTelemetry(new OpenTelemetry({ enrichSpan: oi.enrichSpanWithOpenInference }));
  return true;
}

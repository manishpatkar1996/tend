// Tracing to Arize AX. Off unless ARIZE_SPACE_ID and ARIZE_API_KEY are set (Vercel only; never in tests or CI).
// The AI SDK emits a span for every model call and tool call once a telemetry integration is registered;
// the OpenInference processor keeps only those spans and sends them to Arize's OTLP endpoint.
export const ARIZE_ENDPOINT = process.env.ARIZE_OTLP_ENDPOINT || 'https://otlp.arize.com/v1/traces'; // override only to test locally

export const tracingMode = (): 'arize' | 'off' => (process.env.ARIZE_SPACE_ID && process.env.ARIZE_API_KEY ? 'arize' : 'off');
export const tracingProject = () => process.env.ARIZE_PROJECT_NAME || 'tend';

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
  registerOTel({
    serviceName: 'tend',
    attributes: { [SEMRESATTRS_PROJECT_NAME]: tracingProject() }, // Arize routes spans to a project by this, not by serviceName
    spanProcessors: [
      new oi.OpenInferenceSimpleSpanProcessor({
        exporter: new OTLPTraceExporter({ url: ARIZE_ENDPOINT, headers: { space_id: process.env.ARIZE_SPACE_ID!, api_key: process.env.ARIZE_API_KEY! } }),
        spanFilter: oi.isOpenInferenceSpan,
        reparentOrphanedSpans: true,
      }),
    ],
  });
  registerTelemetry(new OpenTelemetry({ enrichSpan: oi.enrichSpanWithOpenInference }));
  return true;
}

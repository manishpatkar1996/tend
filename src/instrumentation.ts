// Runs once when a server instance starts. Tracing loads only on Node and only when Arize keys are set.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startTracing } = await import('@/lib/ai/tracing');
  await startTracing();
}

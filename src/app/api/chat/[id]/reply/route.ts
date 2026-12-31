import { after } from 'next/server';
import { getSession } from '@/lib/session';
import { streamReply, stopRequested, type ReplyEvent } from '@/lib/chat/reply';
import { llmMode, mockFailingModel } from '@/lib/ai/models';

// Streams the answer to the chat's waiting message as newline-delimited JSON:
// {"t":"status"} while Tend reads, {"t":"tool"} while it looks something up, {"t":"text"} as words arrive, {"t":"done"} at the end.
// Behind the password gate (src/proxy.ts). Leaving the page doesn't stop the answer (it's saved for when you come back);
// the Stop button does, through /api/chat/[id]/stop.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, personaId } = await getSession();
  // e2e only: in mock mode, `x-mock-reply: fail` makes this answer fail like an overloaded model, to test Ask again.
  const model = llmMode() === 'mock' && req.headers.get('x-mock-reply') === 'fail' ? mockFailingModel() : undefined;
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (e: ReplyEvent | { t: 'done'; id: number | null } | { t: 'error'; text: string }) => {
        try { controller.enqueue(enc.encode(JSON.stringify(e) + '\n')); } catch { /* the reader went away */ }
      };
      try {
        const since = new Date();
        const m = await streamReply(db, personaId, id, { model, onEvent: send, defer: (f) => after(f), shouldStop: () => stopRequested(db, id, since) });
        send({ t: 'done', id: m?.id ?? null });
      } catch (e) {
        send({ t: 'error', text: e instanceof Error ? e.message.slice(0, 200) : 'Something went wrong' });
      }
      try { controller.close(); } catch { /* already closed */ }
    },
  });
  return new Response(body, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' } });
}

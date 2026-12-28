import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_COOKIE, passwordToken } from '@/lib/auth';
import { canonical } from '@/lib/slugs';

export async function proxy(request: NextRequest) {
  // One address per workflow and skill: an old id address moves to the readable one before anything renders.
  const moved = canonical(request.nextUrl.pathname);
  if (moved) { const to = request.nextUrl.clone(); to.pathname = moved; return NextResponse.redirect(to, 308); }
  const pw = process.env.DEMO_PASSWORD;
  if (!pw) return NextResponse.next();
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  if (token && token === (await passwordToken(pw))) return NextResponse.next();
  const to = new URL('/login', request.url);
  const { pathname, search } = request.nextUrl;
  if (pathname !== '/') to.searchParams.set('next', pathname + search); // e.g. the demo reset link
  return NextResponse.redirect(to);
}

export const config = {
  matcher: ['/((?!login|api/night|api/health|_next/static|_next/image|favicon.ico).*)'],
};

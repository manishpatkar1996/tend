import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_COOKIE, passwordToken } from '@/lib/auth';

export async function proxy(request: NextRequest) {
  const pw = process.env.DEMO_PASSWORD;
  if (!pw) return NextResponse.next();
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  if (token && token === (await passwordToken(pw))) return NextResponse.next();
  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = {
  matcher: ['/((?!login|api/night|api/health|_next/static|_next/image|favicon.ico).*)'],
};

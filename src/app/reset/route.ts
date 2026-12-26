import { NextResponse, connection, type NextRequest } from 'next/server';
import { getDb } from '@/db/client';
import { resetDemo } from '@/db/seed';
import { PERSONAS } from '@/lib/session';

/**
 * The demo reset link: open /reset (or /reset?as=mike|alex) to put the story back to Monday and land on Home.
 * Behind the password gate like every page; someone signed out signs in first and then comes back here.
 */
export async function GET(request: NextRequest) {
  await connection(); // never run at build time
  const as = request.nextUrl.searchParams.get('as') ?? 'sarah';
  await resetDemo(await getDb());
  const res = NextResponse.redirect(new URL('/', request.url), 303);
  res.cookies.set('tend_persona', (PERSONAS as readonly string[]).includes(as) ? as : 'sarah', { path: '/', sameSite: 'lax' });
  return res;
}

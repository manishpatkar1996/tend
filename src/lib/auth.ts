// Demo gate: one shared password (DEMO_PASSWORD). The cookie holds a hash, not the password.
export const AUTH_COOKIE = 'tend_auth';
export async function passwordToken(password: string) {
  const data = new TextEncoder().encode('tend:' + password);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Where to go after signing in: a path on this site only (never another host). */
export function safeNext(next: string) {
  return /^\/(?![\/\\])/.test(next) ? next : '/';
}

// Demo gate: one shared password (DEMO_PASSWORD). The cookie holds a hash, not the password.
export const AUTH_COOKIE = 'tend_auth';
export async function passwordToken(password: string) {
  const data = new TextEncoder().encode('tend:' + password);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

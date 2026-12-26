import { describe, it, expect } from 'vitest';
import { safeNext } from '@/lib/auth';

describe('safeNext', () => {
  it('keeps paths on this site', () => {
    expect(safeNext('/reset')).toBe('/reset');
    expect(safeNext('/reset?as=mike')).toBe('/reset?as=mike');
    expect(safeNext('/workflows/nda')).toBe('/workflows/nda');
  });
  it('sends anything else to Home', () => {
    for (const x of ['', 'https://evil.example', '//evil.example', '/\\evil.example', 'reset', 'javascript:alert(1)']) expect(safeNext(x)).toBe('/');
  });
});

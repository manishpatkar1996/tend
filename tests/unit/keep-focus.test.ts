import { describe, expect, it } from 'vitest';
import { nextInPlace } from '@/components/keep-focus';

// Stand-ins for controls: gone or disabled ones can't take focus.
type C = { name: string; ok: boolean };
const order = (...xs: C[]) => xs as unknown as HTMLElement[];
const ok = (x: HTMLElement) => (x as unknown as C).ok;
const name = (x?: HTMLElement) => (x as unknown as C | undefined)?.name;

describe('nextInPlace', () => {
  it('goes on to the next control that was after the one pressed', () => {
    const list = order({ name: 'Tab', ok: true }, { name: 'Delete 1', ok: false }, { name: 'Delete 2', ok: true }, { name: 'Add', ok: true });
    expect(name(nextInPlace(list[1], list, ok))).toBe('Delete 2');
  });
  it('skips controls that went with it, and falls back to the one before when nothing after is left', () => {
    const list = order({ name: 'Delete 1', ok: true }, { name: 'Confirm 2', ok: false }, { name: 'Delete 2', ok: false });
    expect(name(nextInPlace(list[1], list, ok))).toBe('Delete 1');
  });
  it('finds nothing when the control wasn\u2019t in the list or nothing is left', () => {
    const list = order({ name: 'A', ok: false });
    expect(nextInPlace(list[0], list, ok)).toBeUndefined();
    expect(nextInPlace({} as HTMLElement, list, ok)).toBeUndefined();
  });
});

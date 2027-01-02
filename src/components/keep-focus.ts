'use client';
import { useEffect, useRef } from 'react';

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
const usable = (el: HTMLElement) => el.isConnected && !el.matches(':disabled') && el.getClientRects().length > 0;

/** Where focus goes when the control a keyboard user pressed is gone: the next control that was after it, else the one before. */
export function nextInPlace(el: HTMLElement, order: HTMLElement[], ok: (x: HTMLElement) => boolean = usable): HTMLElement | undefined {
  const i = order.indexOf(el);
  if (i < 0) return undefined;
  return order.slice(i + 1).find(ok) ?? order.slice(0, i).reverse().find(ok);
}

/**
 * Keeps a keyboard user's place inside a container. When the control they pressed is removed (a Delete, Not mine,
 * Confirm moving a row), focus goes to the next control that was after it, else the one before, instead of dropping to
 * the top of the page. A control that is only disabled while it saves gets focus back once it's enabled. Mouse use is
 * left alone: someone clicking picks where they go next. The chat has its own keeper (`useFocusKeeper`).
 */
export function useKeepFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let keyboard = false;
    let last: { el: HTMLElement; order: HTMLElement[] } | null = null;
    const onKey = () => { keyboard = true; };
    const onPointer = () => { keyboard = false; };
    const onIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      last = box.contains(el) ? { el, order: [...box.querySelectorAll<HTMLElement>(FOCUSABLE)] } : null;
    };
    const restore = () => {
      if (!last || !keyboard) return;
      const a = document.activeElement;
      if (a && a !== document.body && a !== last.el) return;
      const { el, order } = last;
      if (el.isConnected) { if (a !== el && usable(el)) el.focus(); return; }
      nextInPlace(el, order)?.focus();
    };
    const mo = new MutationObserver(restore);
    mo.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    document.addEventListener('focusin', onIn);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      mo.disconnect();
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, []);
  return ref;
}

import { useEffect, useRef, type KeyboardEvent } from 'react';

/**
 * The ARIA tabs pattern for a `role="tablist"`: Left and Right move to the previous or next tab and pick it,
 * Home and End go to the first or last. Pair it with `tabIndex={selected ? 0 : -1}` on each tab, so Tab
 * goes from the picked tab straight into its content instead of through every tab.
 */
export function tabKeys(e: KeyboardEvent<HTMLElement>) {
  if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
  const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const i = tabs.indexOf(document.activeElement as HTMLElement);
  if (i < 0) return;
  e.preventDefault();
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  tabs[n].focus();
  tabs[n].click();
}

/**
 * Keeps the picked tab in sight in a tab row that scrolls sideways (a phone, or a long row). Without it, a link
 * to a later tab (Alex's Home opens Adoption on People and opportunities) showed that tab's content under a row
 * whose visible tabs were all unpicked. Put the returned ref on the `role="tablist"` and pass the picked tab's key.
 * Only the row scrolls, never the page; the margin clears the row's fade at its right edge.
 */
export function useTabInView<T extends HTMLElement = HTMLDivElement>(picked: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const row = ref.current;
    const on = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !on || row.scrollWidth <= row.clientWidth) return;
    const r = row.getBoundingClientRect();
    const t = on.getBoundingClientRect();
    const margin = 64;
    if (t.right > r.right - margin) row.scrollLeft += t.right - r.right + margin;
    else if (t.left < r.left) row.scrollLeft -= r.left - t.left + 16;
  }, [picked]);
  return ref;
}

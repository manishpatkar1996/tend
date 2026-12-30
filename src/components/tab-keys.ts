import type { KeyboardEvent } from 'react';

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

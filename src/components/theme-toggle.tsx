'use client';
import { useSyncExternalStore } from 'react';

// Dark is the default; the choice is kept in this browser only. The theme lives on <html data-theme>.
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const current = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, current, () => 'dark');
  const flip = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('tend-theme', next); } catch {}
    listeners.forEach((f) => f());
  };
  return <button className="themebtn" onClick={flip}>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</button>;
}

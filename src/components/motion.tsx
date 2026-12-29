'use client';
// Small motion helpers used across the app. Each one respects reduced motion: the final state shows at once.
import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Counts a number up from zero when it first appears, e.g. "214 emails" or "3 of 6". Only the first number moves. */
export function CountUp({ text, ms = 700 }: { text: string; ms?: number }) {
  const m = /^(\D*)(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/.exec(text);
  const target = m ? Number(m[2].replace(/,/g, '')) : 0;
  const decimals = m && m[2].includes('.') ? m[2].split('.')[1].length : 0;
  const [v, setV] = useState<number | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!m || reduced()) return;
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const run = () => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / ms);
        setV(target * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); run(); } });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return <>{text}</>;
  const shown = v == null ? m[2] : (decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString('en-US'));
  return <span ref={ref}><span aria-hidden="true">{m[1]}{shown}{m[3]}</span><span className="sronly">{text}</span></span>;
}

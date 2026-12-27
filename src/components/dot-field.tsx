'use client';
import { useEffect, useRef } from 'react';

/**
 * A dot matrix that assembles on load: dots fade in as a wave from the left, then a few brighten in the
 * accent colour and drift, like points of work Tend has noticed. Still (fully drawn, no motion) when the
 * person prefers reduced motion. Decorative only.
 */
export function DotField({ gap = 14, accents = 18, from = 'right' }: { gap?: number; accents?: number; from?: 'right' | 'edges' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue('--muted').trim() || '#888';
    const accent = css.getPropertyValue('--moss').trim() || '#a594ff';
    let w = 0, h = 0, raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    // Fixed seeds so every load looks the same (no random flicker between renders).
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const lit = Array.from({ length: accents }, () => ({ x: rand(), y: rand(), p: rand() * Math.PI * 2 }));
    // Where the dots are strongest: the right side (text sits on the left), or the edges (text in the middle).
    const weight = (x: number, y: number) => {
      if (from === 'right') return 0.08 + 0.92 * Math.pow(x / w, 1.4);
      const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
      return Math.min(1, 0.05 + Math.hypot(dx, dy) * 0.75);
    };
    const start = performance.now();
    const draw = (now: number) => {
      const t = reduce ? 10 : (now - start) / 1000;
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / gap), rows = Math.ceil(h / gap);
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const x = i * gap + gap / 2, y = j * gap + gap / 2;
          // wave in from the left over ~1.2s, fade towards the right and bottom so text stays readable
          const appear = Math.max(0, Math.min(1, t * 1.6 - (i / cols) * 1.4));
          const fade = weight(x, y);
          const vfade = from === 'right' ? 1 - (y / h) * 0.3 : 1;
          ctx.globalAlpha = appear * fade * vfade * 0.7;
          ctx.fillStyle = ink;
          ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
        }
      }
      // accent points: appear after the wave, pulse gently
      const on = Math.max(0, Math.min(1, t - 1));
      for (const d of lit) {
        const x = Math.round(((from === 'right' ? 0.35 + d.x * 0.65 : d.x) * w) / gap) * gap + gap / 2, y = Math.round((d.y * h) / gap) * gap + gap / 2;
        const pulse = reduce ? 0.8 : 0.55 + 0.45 * Math.sin(t * 1.3 + d.p);
        ctx.globalAlpha = on * pulse * Math.max(0.15, weight(x, y));
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(() => size());
    ro.observe(canvas);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [gap, accents, from]);
  return <canvas ref={ref} aria-hidden="true" />;
}

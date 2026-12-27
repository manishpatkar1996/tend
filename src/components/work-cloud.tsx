'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

/** One piece of work on the cloud. Everything is computed on the server; this only draws it. */
export type CloudItem = {
  id: string;
  name: string;
  href: string;
  /** Hours a month it takes: the bubble's size. */
  effort: number;
  /** Steps in the workflow: segments around the edge. */
  steps: number;
  cadence: 'daily' | 'weekly' | 'monthly' | 'rare';
  cadenceLabel: string;
  /** Share Tend did, 0 to 1: the fill level. */
  share: number;
  /** mine: she has a skill. team: a teammate's skill she could reuse. none: no skill yet. spotted: Tend saw it, not set up. */
  skill: 'mine' | 'team' | 'none' | 'spotted';
  skillName: string | null;
  insight: string;
  cluster: string;
};

// Hand-placed so similar work sits together (shared sources, counterparties and steps). Units: the 900 × 380 viewBox.
const SPOTS: Record<string, [number, number]> = {
  vsetup: [110, 110], nda: [300, 150], notes: [130, 270], accr: [330, 296],
  stmt: [565, 140], lic: [655, 256],
  payq: [800, 118], trueup: [795, 300],
};
const CLUSTERS: [string, number, number][] = [['Cash', 215, 34], ['Positions', 600, 50], ['Desk and brokers', 800, 44]];
const PULSE: Record<CloudItem['cadence'], number> = { daily: 2.4, weekly: 4.6, monthly: 8, rare: 11 };

const radius = (effort: number) => 14 + Math.sqrt(effort) * 6.5;

function Bubble({ it, i, on, hover, setHover }: { it: CloudItem; i: number; on: boolean; hover: string | null; setHover: (id: string | null) => void }) {
  const [x, y] = SPOTS[it.id] ?? [450, 190];
  const r = radius(it.effort);
  // Start from a faint scatter and condense into place.
  const sx = ((i * 97) % 220) - 110, sy = ((i * 53) % 160) - 80;
  const circ = 2 * Math.PI * (r + 5);
  const seg = circ / Math.max(it.steps, 1);
  const dashed = it.skill === 'none' || it.skill === 'spotted';
  const level = Math.max(0, Math.min(1, it.share));
  const lift = hover === it.id;
  return (
    <Link href={it.href} aria-label={`${it.name}: ${it.cadenceLabel}, ${Math.round(level * 100)}% done with Tend${it.skillName ? `, skill ${it.skillName}` : ', no skill yet'}`}
      onMouseEnter={() => setHover(it.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(it.id)} onBlur={() => setHover(null)}>
      <g className={'cb' + (lift ? ' lift' : '')} style={{ transform: on ? `translate(${x}px, ${y}px)` : `translate(${x + sx}px, ${y + sy}px)`, opacity: on ? 1 : 0, transitionDelay: `${i * 70}ms` }} data-work={it.id}>
        <circle className="cb-halo" r={r + 10} style={{ animationDuration: `${PULSE[it.cadence]}s` }} />
        <circle className="cb-seg" r={r + 5} strokeDasharray={`${Math.max(seg - 4, 2)} 4`} />
        <clipPath id={`clip-${it.id}`}><circle r={r} /></clipPath>
        <circle className="cb-bg" r={r} />
        <rect className="cb-fill" clipPath={`url(#clip-${it.id})`} x={-r} width={r * 2} y={on ? r - 2 * r * level : r} height={2 * r} style={{ transitionDelay: `${400 + i * 70}ms` }} />
        <circle className={'cb-edge' + (dashed ? ' dashed' : '')} r={r} />
        {it.skill === 'team' && <g transform={`translate(${r * 0.72}, ${-r * 0.72})`}><circle className="cb-badge" r={9} /><text className="cb-badge-t" textAnchor="middle" dy="3.5">T</text></g>}
        <text className="cb-pct" textAnchor="middle" dy="5">{Math.round(level * 100)}%</text>
        <text className="cb-name" textAnchor="middle" y={r + 20}>{it.name}</text>
      </g>
    </Link>
  );
}

/** Your work as a cloud: size is effort, segments are steps, the pulse is how often, fill is the share Tend did, outline is skill status. */
export function WorkCloud({ items }: { items: CloudItem[] }) {
  const [on, setOn] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => { const h = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(h); }, []);
  const h = items.find((x) => x.id === hover);
  return (
    <section className="cloud" aria-label="Your work">
      <div className="cloudhead">
        <h2>Your work</h2>
        <span className="desc">{items.filter((x) => x.skill !== 'spotted').length} workflows, {items.filter((x) => x.skill === 'spotted').length} spotted. Similar work sits together.</span>
        <Link className="btn sm" href="/workflows/new" style={{ marginLeft: 'auto' }}>Add work</Link>
      </div>
      <svg viewBox="0 0 900 380" role="img" aria-label="Your work as a cloud of bubbles">
        {CLUSTERS.map(([l, x, y]) => <text key={l} className="cb-cluster" x={x} y={y} textAnchor="middle">{l}</text>)}
        {items.map((it, i) => <Bubble key={it.id} it={it} i={i} on={on} hover={hover} setHover={setHover} />)}
      </svg>
      <div className="cloudcard" aria-live="polite">
        {h ? (
          <><b>{h.name}</b><span>{h.cadenceLabel}. {Math.round(h.share * 100)}% done with Tend. {h.skillName ? `Skill: ${h.skillName}.` : 'No skill yet.'}</span><span className="ins">{h.insight}</span></>
        ) : (
          <span className="desc">Point at a bubble to see what it is. Size: hours a month. Segments: steps. Pulse: how often. Fill: share Tend did. Dashed: no skill yet. T: a teammate&rsquo;s skill you could reuse.</span>
        )}
      </div>
    </section>
  );
}

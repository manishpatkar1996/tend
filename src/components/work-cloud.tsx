'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { tabKeys } from './tab-keys';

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
// Work that shares inputs: drawn as a faint line with data flowing along it.
const LINKS: [string, string][] = [['nda', 'notes'], ['nda', 'accr'], ['vsetup', 'nda'], ['stmt', 'lic'], ['payq', 'trueup'], ['nda', 'stmt']];
const PULSE: Record<CloudItem['cadence'], number> = { daily: 2.4, weekly: 4.6, monthly: 8, rare: 11 };
// How often a new item arrives (seconds between drops), so busy work visibly fills up.
const ARRIVE: Record<CloudItem['cadence'], number> = { daily: 2.6, weekly: 5.2, monthly: 8.4, rare: 11 };
const LANES: [CloudItem['cadence'], string][] = [['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['rare', 'Now and then']];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
type View = 'map' | 'lanes' | 'week';

const radius = (effort: number) => 14 + Math.sqrt(effort) * 6.5;

/** A filled wave, wider than the bubble, so sliding it sideways looks like moving water. */
function wave(r: number, top: number) {
  const len = 24, amp = 2.2;
  let d = `M ${-r - len * 2} ${r + 4} L ${-r - len * 2} ${top}`;
  for (let x = -r - len * 2; x < r + len * 2; x += len) d += ` q ${len / 4} ${-amp} ${len / 2} 0 t ${len / 2} 0`;
  return d + ` L ${r + len * 2} ${r + 4} Z`;
}

function Bubble({ it, i, on, hover, setHover, setFocus }: { it: CloudItem; i: number; on: boolean; hover: string | null; setHover: (id: string | null) => void; setFocus: (id: string | null) => void }) {
  const [x, y] = SPOTS[it.id] ?? [450, 190];
  const r = radius(it.effort);
  // Start from a faint scatter and condense into place.
  const sx = ((i * 97) % 220) - 110, sy = ((i * 53) % 160) - 80;
  const circ = 2 * Math.PI * (r + 5);
  const seg = circ / Math.max(it.steps, 1);
  const dashed = it.skill === 'none' || it.skill === 'spotted';
  const level = Math.max(0, Math.min(1, it.share));
  const lift = hover === it.id;
  const top = r - 2 * r * level;
  // Where new work comes from: a point outside the bubble, different for each piece of work.
  const ang = (i * 137.5 * Math.PI) / 180;
  const from = { x: Math.cos(ang) * (r + 46), y: Math.sin(ang) * (r + 46) };
  const handled = level > 0;
  return (
    <Link href={it.href} aria-label={`${it.name}: ${it.cadenceLabel}, ${Math.round(level * 100)}% done with Tend${it.skillName ? `, skill ${it.skillName}` : ', no skill yet'}`}
      onMouseEnter={() => setHover(it.id)} onMouseLeave={() => setHover(null)} onFocus={() => setFocus(it.id)} onBlur={() => setFocus(null)}>
      <g className={'cb' + (lift ? ' lift' : '')} style={{ transform: on ? `translate(${x}px, ${y}px)` : `translate(${x + sx}px, ${y + sy}px)`, opacity: on ? 1 : 0, transitionDelay: `${i * 70}ms` }} data-work={it.id}>
        <g className="cb-float" style={{ animationDuration: `${6 + (i % 4) * 1.3}s`, animationDelay: `${-i * 0.9}s` }}>
          <circle className="cb-halo" r={r + 10} style={{ animationDuration: `${PULSE[it.cadence]}s` }} />
          <circle className="cb-drop" r={3} data-handled={handled || undefined} style={{ ['--fx' as string]: `${from.x}px`, ['--fy' as string]: `${from.y}px`, animationDuration: `${ARRIVE[it.cadence]}s`, animationDelay: `${(i * 0.7) % ARRIVE[it.cadence]}s` }} />
          <circle className="cb-seg" r={r + 5} strokeDasharray={`${Math.max(seg - 4, 2)} 4`} />
          <clipPath id={`clip-${it.id}`}><circle r={r} /></clipPath>
          <circle className="cb-bg" r={r} />
          <g clipPath={`url(#clip-${it.id})`}>
            <g className="cb-rise" style={{ transform: on ? 'translateY(0px)' : `translateY(${2 * r * level + 4}px)`, transitionDelay: `${400 + i * 70}ms` }}>
              {level > 0 && <path className="cb-fill cb-wave" d={wave(r, top)} style={{ animationDuration: `${2.4 + (i % 3) * 0.6}s` }} />}
            </g>
          </g>
          <circle className={'cb-edge' + (dashed ? ' dashed' : '')} r={r} />
          {it.skill === 'team' && <g transform={`translate(${r * 0.72}, ${-r * 0.72})`}><circle className="cb-badge" r={9} /><text className="cb-badge-t" textAnchor="middle" dy="3.5">T</text></g>}
          <text className="cb-pct" textAnchor="middle" dy="5">{Math.round(level * 100)}%</text>
          <text className="cb-name" textAnchor="middle" y={r + 20}>{it.name}</text>
        </g>
      </g>
    </Link>
  );
}

function MapView({ items, on, hover, setHover, setFocus }: { items: CloudItem[]; on: boolean; hover: string | null; setHover: (id: string | null) => void; setFocus: (id: string | null) => void }) {
  const ids = new Set(items.map((x) => x.id));
  return (
    <svg viewBox="0 0 900 380" role="group" aria-label="Your work as a cloud of bubbles">
      {CLUSTERS.map(([l, x, y]) => <text key={l} className="cb-cluster" x={x} y={y} textAnchor="middle">{l}</text>)}
      <g className={'cb-links' + (on ? ' on' : '')}>
        {LINKS.filter(([a, b]) => ids.has(a) && ids.has(b)).map(([a, b]) => {
          const [x1, y1] = SPOTS[a], [x2, y2] = SPOTS[b];
          const lit = hover === a || hover === b;
          return <line key={a + b} className={'cb-link' + (lit ? ' lit' : '')} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
      </g>
      {items.map((it, i) => <Bubble key={it.id} it={it} i={i} on={on} hover={hover} setHover={setHover} setFocus={setFocus} />)}
    </svg>
  );
}

function LanesView({ items }: { items: CloudItem[] }) {
  const max = Math.max(...items.map((x) => x.effort), 1);
  return (
    <div className="wlanes" aria-label="Your work by how often it comes">
      {LANES.map(([c, label]) => {
        const rows = items.filter((x) => x.cadence === c).sort((a, b) => b.effort - a.effort);
        return (
          <div className="wlane" key={c}>
            <div className="wlh"><b>{label}</b><span className="desc tnum">{rows.reduce((n, x) => n + x.effort, 0)} h a month</span></div>
            {rows.length ? rows.map((it, i) => (
              <Link className={'wl' + (it.skill === 'none' || it.skill === 'spotted' ? ' gap' : '')} key={it.id} href={it.href} style={{ animationDelay: `${i * 60}ms` }}>
                <span className="wln">{it.name}</span>
                <span className="wlbar" style={{ width: `${30 + (it.effort / max) * 70}%` }}><i style={{ width: `${Math.round(it.share * 100)}%` }} /></span>
                <span className="desc tnum">{it.skill === 'spotted' ? 'Spotted' : `${Math.round(it.share * 100)}% with Tend`}</span>
              </Link>
            )) : <p className="desc">Nothing here yet.</p>}
          </div>
        );
      })}
    </div>
  );
}

/** Which weekdays a piece of work lands on, from how often it comes. */
function daysFor(it: CloudItem, i: number) {
  if (it.cadence === 'daily') return [0, 1, 2, 3, 4];
  if (it.cadence === 'weekly') return [4];
  return [(i * 2 + 1) % 5];
}

function WeekView({ items, day }: { items: CloudItem[]; day: number }) {
  return (
    <>
      <div className="wweek" role="table" aria-label="Your work across the week">
        <div className="wwr wwh" role="row"><span role="columnheader">Work</span>{WEEKDAYS.map((d, i) => <span role="columnheader" key={d} className={i === day ? 'now' : ''}>{d}</span>)}</div>
        {items.map((it, i) => {
          const ds = daysFor(it, i);
          const gap = it.skill === 'spotted' || it.skill === 'none';
          return (
            <div className="wwr" role="row" key={it.id}>
              {/* The name is the row's header and stays a link: role="cell" on the link itself hid that it was one. */}
              <span role="rowheader" style={{ justifyContent: 'flex-start' }}><Link href={it.href} className="wwn">{it.name}</Link></span>
              {WEEKDAYS.map((d, k) => {
                const done = !gap && it.share > 0 && k <= day;
                return (
                  <span role="cell" key={d} className={k === day ? 'now' : ''}>
                    {ds.includes(k) && <><i className={'wwdot' + (gap ? ' gap' : done ? ' done' : '')} style={{ animationDelay: `${(i * 5 + k) * 25}ms` }} title={`${it.name}, ${d}`} aria-hidden="true" /><span className="sronly">{gap ? 'No skill yet' : done ? 'Done with Tend' : 'To come or by hand'}</span></>}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
      <p className="desc" style={{ marginTop: 8 }}>Filled: done with Tend so far this week. Hollow: still to come or done by hand. Dashed: no skill yet.</p>
    </>
  );
}

/** A media query as state: false on the server and in the first render, then the browser's answer (no hydration mismatch). */
function useMedia(query: string) {
  return useSyncExternalStore(
    (on) => { const m = window.matchMedia(query); m.addEventListener('change', on); return () => m.removeEventListener('change', on); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Your work as a cloud: size is effort, segments are steps, the pulse is how often, fill is the share Tend did, outline is skill status. */
export function WorkCloud({ items, day = 0 }: { items: CloudItem[]; day?: number }) {
  const [on, setOn] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  // Keyboard focus wins over the pointer, so a bubble drifting under a resting mouse doesn't change the card.
  const [focus, setFocus] = useState<string | null>(null);
  // On a phone the map's labels are too small to read, so it opens on Lanes; a view picked by hand stays.
  const narrow = useMedia('(max-width: 560px)');
  const touch = useMedia('(hover: none)');
  const [picked, setView] = useState<View | null>(null);
  const view: View = picked ?? (narrow ? 'lanes' : 'map');
  useEffect(() => { const h = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(h); }, []);
  const shown = focus ?? hover;
  const h = items.find((x) => x.id === shown);
  return (
    <section className="cloud" aria-label="Your work">
      <div className="cloudhead">
        <h2>Your work</h2>
        <span className="desc">{items.filter((x) => x.skill !== 'spotted').length} workflows, {items.filter((x) => x.skill === 'spotted').length} spotted.</span>
        <div className="seg" role="tablist" onKeyDown={tabKeys} aria-label="View" style={{ marginLeft: 'auto' }}>
          {(['map', 'lanes', 'week'] as View[]).map((v) => <button key={v} role="tab" aria-selected={view === v} tabIndex={view === v ? 0 : -1} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v === 'map' ? 'Map' : v === 'lanes' ? 'Lanes' : 'Week'}</button>)}
        </div>
        <Link className="btn sm" href="/workflows/new">Add work</Link>
      </div>
      {view === 'map' && <MapView items={items} on={on} hover={shown} setHover={setHover} setFocus={setFocus} />}
      {view === 'lanes' && <LanesView items={items} />}
      {view === 'week' && <WeekView items={items} day={Math.min(day, 4)} />}
      {view === 'map' && (
        <div className="cloudcard" aria-live="polite">
          {h ? (
            <><b>{h.name}</b><span>{h.cadenceLabel}. {Math.round(h.share * 100)}% done with Tend. {h.skillName ? `Skill: ${h.skillName}.` : 'No skill yet.'}</span><span className="ins">{h.insight}</span></>
          ) : (
            <span className="desc">{touch ? 'Tap a bubble to open its workflow.' : 'Point at a bubble to see what it is.'} Size: hours a month. Dots: new work arriving. Fill: share Tend did. Lines: work that shares inputs. Dashed: no skill yet. T: a teammate&rsquo;s skill you could reuse.</span>
          )}
        </div>
      )}
    </section>
  );
}

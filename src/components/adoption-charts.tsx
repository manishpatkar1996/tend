'use client';
// Small, hand-built charts for the Adoption page. One hue (the accent) for single series, a validated five-step
// ramp (--r1..--r5) for ordered stages and heat. Every mark has a hover tooltip and a keyboard-focusable label;
// each chart can show its numbers as a table.
import { useRef, useState } from 'react';

type Tip = { x: number; y: number; text: string } | null;

/** A tooltip that follows any element with data-tip inside the wrapper (mouse and keyboard focus). */
export function TipBox({ children, className }: { children: React.ReactNode; className?: string }) {
  const [tip, setTip] = useState<Tip>(null);
  const box = useRef<HTMLDivElement>(null);
  const show = (el: Element | null, cx?: number, cy?: number) => {
    const t = (el as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
    const b = box.current?.getBoundingClientRect();
    if (!t || !b) return setTip(null);
    const r = t.getBoundingClientRect();
    setTip({ x: (cx ?? r.left + r.width / 2) - b.left, y: (cy ?? r.top) - b.top, text: t.dataset.tip ?? '' });
  };
  return (
    <div ref={box} className={'tipbox ' + (className ?? '')} onMouseMove={(e) => show(e.target as Element, e.clientX, e.clientY)} onMouseLeave={() => setTip(null)} onFocus={(e) => show(e.target)} onBlur={() => setTip(null)}>
      {children}
      {tip && <div className="charttip" role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
    </div>
  );
}

/** A sparkline for a KPI tile: the trend's shape, last point marked. */
export function Spark({ values, label }: { values: number[]; label: string }) {
  const w = 120, h = 34, pad = 3;
  const min = Math.min(...values), max = Math.max(...values);
  const x = (i: number) => pad + (i * (w - pad * 2)) / (values.length - 1);
  const y = (v: number) => h - pad - ((v - min) / (max - min || 1)) * (h - pad * 2);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${label}: ${values.join(', ')}`}>
      <path d={`${d}L${x(values.length - 1)},${h}L${x(0)},${h}Z`} className="sparkfill" />
      <path d={d} className="sparkline" pathLength={1} />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3} className="sparkdot" />
    </svg>
  );
}

const bucket = (v: number, max: number) => (v <= 0 ? 0 : Math.min(5, Math.max(1, Math.ceil((v / max) * 5))));

/** A heat grid: rows by columns, five shades of one hue, empty cells in the line colour. */
export function Heat({ rows, cols, values, unit = '%', max = 100, caption, empty = 'No data' }: { rows: string[]; cols: string[]; values: (number | null)[][]; unit?: string; max?: number; caption: string; empty?: string }) {
  const [table, setTable] = useState(false);
  return (
    <figure className="chart">
      <figcaption className="chartcap"><span>{caption}</span><button className="linkbtn" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show as table'}</button></figcaption>
      {table ? (
        <div className="tablewrap"><table><thead><tr><th></th>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={r}><td>{r}</td>{values[i].map((v, j) => <td key={j}>{v == null ? '\u2014' : `${v}${unit}`}</td>)}</tr>)}</tbody></table></div>
      ) : (
        <TipBox className="heat" >
          <div className="heatgrid" style={{ '--cols': cols.length } as React.CSSProperties}>
            {/* On a phone every other column label hides (counting back from the latest), so the labels don't run together. */}
            <span />{cols.map((c, j) => <span key={c} className={'heatcol' + ((cols.length - 1 - j) % 2 ? ' alt' : '')}>{c}</span>)}
            {rows.map((r, i) => [
              <span key={r} className="heatrow">{r}</span>,
              ...values[i].map((v, j) => {
                const b = v == null ? 'none' : bucket(v, max);
                const last = j === cols.length - 1;
                return <span key={r + j} className={`heatcell rk${b}`} style={{ animationDelay: `${(i * cols.length + j) * 12}ms` }} tabIndex={0} role="img" data-tip={`${r}, ${cols[j]}: ${v == null ? empty : `${v}${unit}`}`} aria-label={`${r}, ${cols[j]}: ${v == null ? empty : `${v}${unit}`}`}>{last && v != null ? <b>{v}{unit}</b> : null}</span>;
              }),
            ])}
          </div>
          <div className="heatkey" aria-hidden="true"><span>Less</span>{[1, 2, 3, 4, 5].map((k) => <i key={k} className={`rk${k}`} />)}<span>More</span><i className="rk0" /><span>None</span><i className="rknone" /><span>{empty}</span></div>
        </TipBox>
      )}
    </figure>
  );
}

export type Stage = { name: string; n: number; why?: string };

/** A funnel: one bar per stage, the drop between stages called out with its main reason. */
export function Funnel({ stages, caption }: { stages: Stage[]; caption: string }) {
  const [table, setTable] = useState(false);
  const max = stages[0]?.n ?? 1;
  return (
    <figure className="chart">
      <figcaption className="chartcap"><span>{caption}</span><button className="linkbtn" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show as table'}</button></figcaption>
      {table ? (
        <div className="tablewrap"><table><thead><tr><th>Stage</th><th>People</th><th>Of previous</th><th>Main reason for the drop</th></tr></thead><tbody>{stages.map((s, i) => <tr key={s.name}><td>{s.name}</td><td>{s.n}</td><td>{i ? `${Math.round((s.n / stages[i - 1].n) * 100)}%` : '\u2014'}</td><td>{s.why ?? ''}</td></tr>)}</tbody></table></div>
      ) : (
        <TipBox className="funnel2">
          {stages.map((s, i) => {
            const drop = i ? stages[i - 1].n - s.n : 0;
            return (
              <div key={s.name}>
                {i > 0 && drop > 0 && <div className="fdrop"><span className="fdropn">{'\u2212'}{drop}</span>{s.why ? <span>{s.why}</span> : <span className="desc">no single reason</span>}</div>}
                <div className="fstage" tabIndex={0} data-tip={`${s.name}: ${s.n} of ${max} (${Math.round((s.n / max) * 100)}%)`}>
                  <span className="fsname">{s.name}</span>
                  <span className="fbar"><i style={{ width: `${(s.n / max) * 100}%`, animationDelay: `${i * 60}ms` }} /></span>
                  <span className="fnum"><b>{s.n}</b>{i > 0 && <small>{Math.round((s.n / stages[i - 1].n) * 100)}%</small>}</span>
                </div>
              </div>
            );
          })}
        </TipBox>
      )}
    </figure>
  );
}

/** Teams on the adoption ladder: one bar per team, split by the furthest stage each person reached. */
export function Ladder({ teams, stages, caption }: { teams: { name: string; counts: number[]; eligible: number }[]; stages: string[]; caption: string }) {
  const [table, setTable] = useState(false);
  return (
    <figure className="chart">
      <figcaption className="chartcap"><span>{caption}</span><button className="linkbtn" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show as table'}</button></figcaption>
      <div className="ladkey">{stages.map((s, i) => <span key={s}><i className={`rk${i + 1}`} />{s}</span>)}<span><i className="rk0" />Not yet</span></div>
      {table ? (
        <div className="tablewrap"><table><thead><tr><th>Team</th><th>Eligible</th>{stages.map((s) => <th key={s}>{s}</th>)}</tr></thead><tbody>{teams.map((t) => <tr key={t.name}><td>{t.name}</td><td>{t.eligible}</td>{t.counts.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>
      ) : (
        <TipBox className="ladder">
          {teams.map((t) => {
            const none = t.eligible - t.counts.reduce((a, b) => a + b, 0);
            return (
              <div className="ladrow" key={t.name}>
                <span className="ladname">{t.name}<small>{t.eligible} eligible</small></span>
                <span className="ladbar">
                  {t.counts.map((c, i) => c > 0 && <i key={i} className={`rk${i + 1}`} style={{ flexGrow: c }} tabIndex={0} role="img" data-tip={`${t.name}: ${c} at ${stages[i]}`} aria-label={`${t.name}: ${c} at ${stages[i]}`}>{c >= 3 ? c : ''}</i>)}
                  {none > 0 && <i className="rk0" style={{ flexGrow: none }} tabIndex={0} role="img" data-tip={`${t.name}: ${none} not yet aware`} aria-label={`${t.name}: ${none} not yet aware`}>{none >= 3 ? none : ''}</i>}
                </span>
              </div>
            );
          })}
        </TipBox>
      )}
    </figure>
  );
}

/** Before and after for one measure per row: two dots joined by a line, shorter is better. */
export function Dumbbell({ rows, caption }: { rows: { label: string; before: number; now: number; unit: string; fmt?: (v: number) => string }[]; caption: string }) {
  return (
    <figure className="chart">
      <figcaption className="chartcap"><span>{caption}</span></figcaption>
      <TipBox className="dumb">
        {rows.map((r) => {
          const max = Math.max(r.before, r.now) * 1.08;
          const f = r.fmt ?? ((v: number) => `${v} ${r.unit}`);
          const pct = Math.round(((r.before - r.now) / r.before) * 100);
          return (
            <div className="dumbrow" key={r.label} tabIndex={0} data-tip={`${r.label}: ${f(r.before)} before, ${f(r.now)} now (${pct}% faster)`}>
              <span className="dumblabel">{r.label}</span>
              <span className="dumbtrack">
                <i className="dumbline" style={{ left: `${(r.now / max) * 100}%`, width: `${((r.before - r.now) / max) * 100}%` }} />
                <i className="dumbdot before" style={{ left: `${(r.before / max) * 100}%` }} />
                <i className="dumbdot now" style={{ left: `${(r.now / max) * 100}%` }} />
              </span>
              <span className="dumbval"><b>{f(r.now)}</b><small>was {f(r.before)}</small></span>
            </div>
          );
        })}
        <div className="dumbkey"><span><i className="dumbdot now static" /> Now</span><span><i className="dumbdot before static" /> Before Tend</span></div>
      </TipBox>
    </figure>
  );
}

/** Ranked horizontal bars in one colour, value at the end. */
export function Bars({ rows, caption, unit = '' }: { rows: { label: string; v: number; note?: string }[]; caption: string; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.v));
  return (
    <figure className="chart">
      <figcaption className="chartcap"><span>{caption}</span></figcaption>
      <TipBox className="bars">
        {rows.map((r, i) => (
          <div className="barrow" key={r.label} tabIndex={0} data-tip={`${r.label}: ${r.v}${unit}${r.note ? `. ${r.note}` : ''}`}>
            <span className="barlabel">{r.label}{r.note && <small>{r.note}</small>}</span>
            <span className="bartrack"><i style={{ width: `${(r.v / max) * 100}%`, animationDelay: `${i * 50}ms` }} /></span>
            <span className="barval">{r.v}{unit}</span>
          </div>
        ))}
      </TipBox>
    </figure>
  );
}

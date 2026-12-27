// The ring: the share of a piece of work Tend did. The same glyph on Home, the workflow list and each workflow.
export function Ring({ done, total, size = 22, label }: { done: number; total: number; size?: number; label?: string }) {
  const share = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const r = size / 2 - 2.5;
  const c = 2 * Math.PI * r;
  const pct = Math.round(share * 100);
  return (
    <span className="tendring" role="img" aria-label={`${pct}% done with Tend${label ? `: ${label}` : ''}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="rtrack" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="3" />
        <circle className="rfill" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="3" strokeLinecap="round"
          strokeDasharray={`${c * share} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      {label && <span><b>{pct}%</b> {label}</span>}
    </span>
  );
}

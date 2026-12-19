interface ScoreBadgeProps {
  score: number;
  size?: 'sm' | 'md';
  label?: string;
}

export function ScoreBadge({ score, size = 'md', label }: ScoreBadgeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = size === 'sm' ? 14 : 18;
  const stroke = size === 'sm' ? 3 : 3.5;
  const dim = (r + stroke) * 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  const tone =
    clamped >= 80
      ? 'stroke-violet-600 dark:stroke-violet-400'
      : clamped >= 65
        ? 'stroke-indigo-500 dark:stroke-indigo-400'
        : 'stroke-slate-400 dark:stroke-slate-500';

  return (
    <div className="inline-flex items-center gap-2 shrink-0" aria-label={`Compatibility score ${clamped} percent`}>
      <div className="relative flex items-center justify-center" style={{ width: dim, height: dim }}>
        <svg width={dim} height={dim} className="-rotate-90" viewBox={`0 0 ${dim} ${dim}`}>
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={r}
            fill="none"
            className="stroke-slate-200 dark:stroke-slate-700"
            strokeWidth={stroke}
          />
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={r}
            fill="none"
            className={`${tone} transition-all duration-500`}
            strokeWidth={stroke}
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span
          className={`absolute font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 ${
            size === 'sm' ? 'text-[10px]' : 'text-[11px]'
          }`}
        >
          {clamped}%
        </span>
      </div>
      {label && <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">{label}</span>}
    </div>
  );
}

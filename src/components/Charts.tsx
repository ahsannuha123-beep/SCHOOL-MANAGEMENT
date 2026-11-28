import React from 'react';

export interface BarSeriesItem {
  label: string;
  value: number;
  secondaryValue?: number;
  hint?: string;
}

export const SimpleBarChart: React.FC<{
  data: BarSeriesItem[];
  height?: number;
  primaryColor?: string;
  secondaryColor?: string;
  unit?: string;
  styleVariant?: 'bar' | 'line' | 'minimal';
}> = ({
  data,
  height = 188,
  primaryColor = 'var(--af-secondary)',
  secondaryColor = 'var(--af-accent)',
  unit = '',
  styleVariant = 'bar',
}) => {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center text-xs text-[var(--af-muted)]" style={{ height }}>
        No data recorded yet
      </div>
    );
  }

  const maxVal = Math.max(1, ...data.flatMap((d) => [d.value, d.secondaryValue ?? 0]));

  if (styleVariant === 'line') {
    const w = 480;
    const h = height - 28;
    const padX = 24;
    const stepX = data.length > 1 ? (w - padX * 2) / (data.length - 1) : 0;
    const points = data
      .map((d, i) => {
        const x = data.length === 1 ? w / 2 : padX + i * stepX;
        const y = h - 10 - (d.value / maxVal) * (h - 24);
        return `${x},${y}`;
      })
      .join(' ');

    return (
      <div className="w-full">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible" style={{ height: h }}>
          <line
            x1={padX}
            y1={h - 10}
            x2={w - padX}
            y2={h - 10}
            stroke="var(--af-border)"
            strokeWidth="1"
          />
          <polyline
            fill="none"
            stroke={primaryColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points}
          />
          {data.map((d, i) => {
            const x = data.length === 1 ? w / 2 : padX + i * stepX;
            const y = h - 10 - (d.value / maxVal) * (h - 24);
            return (
              <g key={d.label}>
                <circle cx={x} cy={y} r="4" fill={primaryColor} stroke="#ffffff" strokeWidth="1.25" />
                <title>{`${d.label}: ${d.value}${unit}`}</title>
              </g>
            );
          })}
        </svg>
        <div className="flex justify-between gap-1 mt-1 text-[11px] text-[var(--af-muted)]">
          {data.map((d) => (
            <span key={d.label} className="truncate text-center flex-1">
              {d.label}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col justify-end" style={{ height }}>
      <div className="flex items-end gap-2.5 flex-1 pt-4 pb-1.5 border-b border-[var(--af-border)]">
        {data.map((d) => {
          const pct = Math.max(6, Math.round((d.value / maxVal) * 100));
          const secPct =
            d.secondaryValue !== undefined
              ? Math.max(6, Math.round((d.secondaryValue / maxVal) * 100))
              : 0;
          return (
            <div key={d.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group min-w-0">
              <span className="text-[11px] font-mono font-medium tabular-nums text-[var(--af-muted)]">
                {d.value}
                {unit}
              </span>
              <div className="w-full flex items-end justify-center gap-1 h-full max-h-[126px]">
                <div
                  title={d.hint || `${d.label}: ${d.value}${unit}`}
                  className="w-full max-w-[26px] transition-all duration-200 rounded-t-sm"
                  style={{
                    height: `${pct}%`,
                    backgroundColor: primaryColor,
                    opacity: styleVariant === 'minimal' ? 0.78 : 0.9,
                  }}
                />
                {d.secondaryValue !== undefined && (
                  <div
                    title={`${d.label} (2): ${d.secondaryValue}${unit}`}
                    className="w-full max-w-[20px] transition-all duration-300 rounded-t-md"
                    style={{
                      height: `${secPct}%`,
                      backgroundColor: secondaryColor,
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2.5 pt-2">
        {data.map((d) => (
          <div key={d.label} className="flex-1 text-center text-[11px] font-medium text-[var(--af-muted)] truncate">
            {d.label}
          </div>
        ))}
      </div>
    </div>
  );
};

export const DonutBreakdownChart: React.FC<{
  segments: Array<{ label: string; value: number; color: string }>;
  centerLabel?: string;
  centerValue?: string;
}> = ({ segments, centerLabel, centerValue }) => {
  const total = segments.reduce((acc, s) => acc + s.value, 0);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="flex items-center gap-5 flex-wrap">
      <div className="relative w-28 h-28 shrink-0">
        <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="var(--af-border)"
            strokeOpacity="0.45"
            strokeWidth="12"
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = seg.value / total;
              const dash = frac * circumference;
              const offset = -cumulative * circumference;
              cumulative += frac;
              return (
                <circle
                  key={seg.label}
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeLinecap="butt"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-sm font-bold font-mono tabular-nums text-[var(--af-heading)]">
            {centerValue ?? total}
          </span>
          {centerLabel && (
            <span className="text-[10px] text-[var(--af-muted)]">{centerLabel}</span>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-2 min-w-[140px]">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between text-xs gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate text-[var(--af-body)] font-medium">{seg.label}</span>
              </div>
              <span className="font-mono tabular-nums text-[var(--af-heading)] font-semibold">
                {seg.value.toLocaleString()} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

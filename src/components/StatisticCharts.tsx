import React from 'react';

const PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#6366f1'];

const fmtNum = (n: number) => new Intl.NumberFormat('en-IN').format(Math.round(n || 0));
const fmtInrCompact = (n: number) => {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${Math.round(n || 0)}`;
};

const EmptyState: React.FC<{ message?: string }> = ({ message = 'No data available for this range.' }) => (
  <div className="flex h-44 items-center justify-center text-xs italic text-slate-400">{message}</div>
);

export const BarChartViz: React.FC<{
  items: { label: string; value: number; subValue?: string; color?: string }[];
  unit?: string;
}> = ({ items, unit = '' }) => {
  if (!items.length) return <EmptyState />;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-2.5">
      {items.map((item, idx) => {
        const w = (item.value / max) * 100;
        const color = item.color || PALETTE[idx % PALETTE.length];
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-slate-700">{item.label}</span>
              <span className="shrink-0 font-bold tabular-nums text-slate-900">
                {fmtNum(item.value)}{unit}
                {item.subValue && <span className="ml-1.5 font-medium text-slate-400">({item.subValue})</span>}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(item.value > 0 ? 2 : 0, w)}%`, backgroundColor: color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const GroupedStackedBarViz: React.FC<{
  rows: { label: string; segments: { name: string; value: number; color: string }[] }[];
  stacked?: boolean;
}> = ({ rows, stacked = true }) => {
  if (!rows.length) return <EmptyState />;
  const seriesNames = rows[0]?.segments || [];
  const maxTotal = Math.max(
    1,
    ...rows.map((r) => (stacked ? r.segments.reduce((s, seg) => s + seg.value, 0) : Math.max(...r.segments.map((seg) => seg.value), 0)))
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
        {seriesNames.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <div className="space-y-2.5">
        {rows.map((row) => {
          const rowTotal = row.segments.reduce((s, seg) => s + seg.value, 0);
          return (
            <div key={row.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="truncate font-semibold text-slate-700">{row.label}</span>
                <span className="text-[11px] font-bold tabular-nums text-slate-500">
                  {stacked ? fmtNum(rowTotal) : row.segments.map((s) => `${s.name}: ${s.value}`).join(' • ')}
                </span>
              </div>
              {stacked ? (
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  {row.segments.map((seg) => {
                    const pctW = (seg.value / maxTotal) * 100;
                    if (pctW <= 0) return null;
                    return <div key={seg.name} style={{ width: `${pctW}%`, backgroundColor: seg.color }} title={`${row.label} — ${seg.name}: ${seg.value}`} />;
                  })}
                </div>
              ) : (
                <div className="space-y-1">
                  {row.segments.map((seg) => (
                    <div key={seg.name} className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full" style={{ width: `${(seg.value / maxTotal) * 100}%`, backgroundColor: seg.color }} title={`${seg.name}: ${seg.value}`} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const LineAreaChartViz: React.FC<{
  labels: string[];
  series: { name: string; values: number[]; color: string }[];
  area?: boolean;
  isCurrency?: boolean;
}> = ({ labels, series, area = false, isCurrency = false }) => {
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  if (!labels.length || !series.length) return <EmptyState />;
  const svgW = 540, svgH = 210, ml = isCurrency ? 54 : 36, mr = 14, mt = 14, mb = 32;
  const cw = svgW - ml - mr, ch = svgH - mt - mb;
  const maxVal = Math.max(1, ...series.flatMap((s) => s.values));
  const stepX = labels.length > 1 ? cw / (labels.length - 1) : cw / 2;
  const getX = (i: number) => (labels.length === 1 ? cw / 2 : i * stepX);
  const getY = (v: number) => ch - (v / maxVal) * ch;
  const xStep = Math.max(1, Math.ceil(labels.length / 6));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
        <div className="flex flex-wrap gap-3">
          {series.map((s) => (
            <span key={s.name} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
        {hoverIdx !== null && labels[hoverIdx] && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px]">
            <span className="font-bold text-slate-800">{labels[hoverIdx]}</span>
            {series.map((s) => (
              <span key={s.name} style={{ color: s.color }} className="font-bold tabular-nums">
                {s.name}: {isCurrency ? fmtInrCompact(s.values[hoverIdx] || 0) : fmtNum(s.values[hoverIdx] || 0)}
              </span>
            ))}
          </div>
        )}
      </div>
      <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-auto w-full select-none" onMouseLeave={() => setHoverIdx(null)}>
        <g transform={`translate(${ml},${mt})`}>
          {[0, 0.5, 1].map((t, idx) => {
            const y = ch - t * ch, val = maxVal * t;
            return (
              <g key={idx}>
                <line x1={0} y1={y} x2={cw} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={-6} y={y + 3} textAnchor="end" fontSize={9} fill="#94a3b8">{isCurrency ? fmtInrCompact(val) : Math.round(val)}</text>
              </g>
            );
          })}
          {series.map((s) => {
            const pts = s.values.map((v, i) => `${getX(i)},${getY(v)}`).join(' ');
            return (
              <g key={s.name}>
                {area && labels.length > 1 && <polygon points={`0,${ch} ${pts} ${getX(labels.length - 1)},${ch}`} fill={s.color} fillOpacity={0.14} />}
                {labels.length > 1 ? <polyline points={pts} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinejoin="round" /> : <circle cx={getX(0)} cy={getY(s.values[0] || 0)} r={4} fill={s.color} />}
              </g>
            );
          })}
          {hoverIdx !== null && labels[hoverIdx] && (
            <g>
              <line x1={getX(hoverIdx)} y1={0} x2={getX(hoverIdx)} y2={ch} stroke="#94a3b8" strokeDasharray="3 3" strokeWidth={1} />
              {series.map((s) => <circle key={s.name} cx={getX(hoverIdx)} cy={getY(s.values[hoverIdx] || 0)} r={3.5} fill={s.color} stroke="#fff" strokeWidth={1.2} />)}
            </g>
          )}
          {labels.map((lbl, i) => (i % xStep === 0 || i === labels.length - 1 ? <text key={lbl + i} x={getX(i)} y={ch + 16} textAnchor="middle" fontSize={9} fill="#94a3b8">{lbl.length > 7 ? lbl.slice(5) : lbl}</text> : null))}
          {labels.map((lbl, i) => {
            const colW = labels.length > 1 ? cw / labels.length : cw;
            const colX = labels.length > 1 ? Math.max(0, getX(i) - colW / 2) : 0;
            return <rect key={`hit-${lbl}-${i}`} x={colX} y={0} width={colW} height={ch} fill="transparent" className="cursor-crosshair" onMouseEnter={() => setHoverIdx(i)} />;
          })}
        </g>
      </svg>
    </div>
  );
};

export const DonutChartViz: React.FC<{ slices: { label: string; value: number; color: string }[]; centerLabel?: string }> = ({ slices, centerLabel = 'Total' }) => {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (!total) return <EmptyState />;
  let off = 0;
  const stops = slices.filter((s) => s.value > 0).map((s) => {
    const start = off;
    off += (s.value / total) * 100;
    return `${s.color} ${start}% ${off}%`;
  });
  return (
    <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[140px_1fr]">
      <div className="flex justify-center">
        <div className="relative h-32 w-32 rounded-full" style={{ background: `conic-gradient(${stops.join(', ')})` }}>
          <div className="absolute inset-[24%] flex flex-col items-center justify-center rounded-full bg-white shadow-inner">
            <span className="text-base font-extrabold tabular-nums text-slate-900">{fmtNum(total)}</span>
            <span className="text-[10px] text-slate-400">{centerLabel}</span>
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {slices.map((s) => (
          <div key={s.label} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-semibold text-slate-700"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />{s.label}</span>
            <span className="font-bold tabular-nums text-slate-900">{fmtNum(s.value)} ({((s.value / total) * 100).toFixed(1)}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const TreemapViz: React.FC<{ items: { label: string; value: number }[]; isCurrency?: boolean }> = ({ items, isCurrency = false }) => {
  const filtered = items.filter((i) => i.value > 0).slice(0, 8);
  if (!filtered.length) return <EmptyState />;
  const total = filtered.reduce((s, i) => s + i.value, 0);
  return (
    <div className="flex min-h-[180px] flex-wrap gap-1.5">
      {filtered.map((item, idx) => {
        const share = (item.value / total) * 100;
        return (
          <div key={item.label} style={{ flexGrow: Math.max(10, Math.round(share * 10)), flexBasis: share > 25 ? '45%' : share > 12 ? '28%' : '20%', backgroundColor: PALETTE[idx % PALETTE.length] }} className="flex min-h-[68px] flex-col justify-between rounded-xl p-2.5 text-white shadow-2xs">
            <span className="line-clamp-2 text-[11px] font-bold leading-tight">{item.label}</span>
            <span className="mt-1 text-xs font-extrabold tabular-nums">{isCurrency ? fmtInrCompact(item.value) : fmtNum(item.value)} ({share.toFixed(0)}%)</span>
          </div>
        );
      })}
    </div>
  );
};

export const FunnelViz: React.FC<{ stages: { label: string; value: number; color: string }[] }> = ({ stages }) => {
  if (!stages.length) return <EmptyState />;
  const max = Math.max(1, ...stages.map((s) => s.value));
  return (
    <div className="space-y-2">
      {stages.map((st, idx) => {
        const widthPct = Math.max(12, (st.value / max) * 100);
        const drop = idx > 0 && stages[idx - 1].value > 0 ? Math.round(((stages[idx - 1].value - st.value) / stages[idx - 1].value) * 100) : null;
        return (
          <div key={st.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">{st.label}</span>
              <span className="font-bold tabular-nums text-slate-900">{fmtNum(st.value)}{drop !== null && drop > 0 ? <span className="ml-1.5 text-[10px] font-medium text-rose-500">(-{drop}%)</span> : null}</span>
            </div>
            <div className="flex justify-center">
              <div className="h-5 rounded-md transition-all" style={{ width: `${widthPct}%`, backgroundColor: st.color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

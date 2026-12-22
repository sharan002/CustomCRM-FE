import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icons } from './Icons';

export type DateRangePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'month'
  | 'last_month'
  | '28d'
  | 'custom';

export interface DateRangeValue {
  range: DateRangePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

const PRESETS: { id: DateRangePreset; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'This Week (Sun-Today)' },
  { id: 'last_week', label: 'Last Week (Sun - Sat)' },
  { id: 'month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: '28d', label: 'Last 28 Days' },
];

const toYmd = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const toDmy = (ymd: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '';
  const [y, m, d] = ymd.split('-');
  return `${d}-${m}-${y}`;
};

const parseDmy = (dmy: string) => {
  const m = dmy.trim().match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (!m) return '';
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const dt = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return '';
  return iso;
};

function presetDates(preset: DateRangePreset): { start: string; end: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const add = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

  switch (preset) {
    case 'today':
      return { start: toYmd(today), end: toYmd(today) };
    case 'yesterday': {
      const y = add(today, -1);
      return { start: toYmd(y), end: toYmd(y) };
    }
    case 'this_week': {
      const sun = add(today, -today.getDay());
      return { start: toYmd(sun), end: toYmd(today) };
    }
    case 'last_week': {
      const lastSat = add(today, -(today.getDay() + 1));
      const lastSun = add(lastSat, -6);
      return { start: toYmd(lastSun), end: toYmd(lastSat) };
    }
    case 'month': {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      return { start: toYmd(first), end: toYmd(today) };
    }
    case 'last_month': {
      const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const last = new Date(today.getFullYear(), today.getMonth(), 0);
      return { start: toYmd(first), end: toYmd(last) };
    }
    case '28d':
      return { start: toYmd(add(today, -27)), end: toYmd(today) };
    default:
      return { start: '', end: '' };
  }
}

export const DateRangePicker: React.FC<{
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
}> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [draftRange, setDraftRange] = useState<DateRangePreset>(value.range);
  const [draftStart, setDraftStart] = useState(value.startDate);
  const [draftEnd, setDraftEnd] = useState(value.endDate);
  const [startText, setStartText] = useState(toDmy(value.startDate));
  const [endText, setEndText] = useState(toDmy(value.endDate));
  const [viewMonth, setViewMonth] = useState(() => {
    const base = value.startDate ? new Date(`${value.startDate}T12:00:00`) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setDraftRange(value.range);
    setDraftStart(value.startDate);
    setDraftEnd(value.endDate);
    setStartText(toDmy(value.startDate));
    setEndText(toDmy(value.endDate));
    const base = value.startDate ? new Date(`${value.startDate}T12:00:00`) : new Date();
    setViewMonth(new Date(base.getFullYear(), base.getMonth(), 1));
  }, [open, value]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const triggerLabel = useMemo(() => {
    if (value.range === 'custom') {
      if (value.startDate && value.endDate) return `${toDmy(value.startDate)} – ${toDmy(value.endDate)}`;
      if (value.startDate) return `From ${toDmy(value.startDate)}`;
      if (value.endDate) return `Until ${toDmy(value.endDate)}`;
      return 'Custom Range';
    }
    return PRESETS.find((p) => p.id === value.range)?.label || 'All Time';
  }, [value]);

  const monthLabel = viewMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(toYmd(new Date(year, month, d)));
    return cells;
  }, [viewMonth]);

  const pickPreset = (id: DateRangePreset) => {
    setDraftRange(id);
    const { start, end } = presetDates(id);
    setDraftStart(start);
    setDraftEnd(end);
    setStartText(toDmy(start));
    setEndText(toDmy(end));
    if (start) {
      const dt = new Date(`${start}T12:00:00`);
      setViewMonth(new Date(dt.getFullYear(), dt.getMonth(), 1));
    }
  };

  const pickDay = (ymd: string) => {
    setDraftRange('custom');
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(ymd);
      setDraftEnd('');
      setStartText(toDmy(ymd));
      setEndText('');
    } else if (ymd < draftStart) {
      setDraftEnd(draftStart);
      setDraftStart(ymd);
      setStartText(toDmy(ymd));
      setEndText(toDmy(draftStart));
    } else {
      setDraftEnd(ymd);
      setEndText(toDmy(ymd));
    }
  };

  const apply = () => {
    onChange({
      range: draftRange,
      startDate: draftStart,
      endDate: draftEnd,
    });
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
      >
        <Icons.Calendar className="h-3.5 w-3.5 text-slate-400" />
        <span>{triggerLabel}</span>
        <Icons.ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 flex w-[92vw] max-w-[490px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:flex-row">
          {/* Left Presets */}
          <div className="flex flex-col gap-1 border-b border-slate-200 pb-3 sm:w-44 sm:shrink-0 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-3">
            {PRESETS.map((p) => {
              const active = draftRange === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pickPreset(p.id)}
                  className={`rounded-lg px-3 py-2 text-left text-xs transition ${
                    active ? 'bg-brand-50 font-semibold text-brand-700' : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Right Calendar */}
          <div className="flex-1 pt-3 sm:pl-4 sm:pt-0">
            <h4 className="mb-3 text-sm font-bold text-slate-900">Select date range</h4>

            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Start Date</label>
                <div className="relative">
                  <input
                    value={startText}
                    onChange={(e) => {
                      const v = e.target.value;
                      setStartText(v);
                      const iso = parseDmy(v);
                      if (iso) {
                        setDraftRange('custom');
                        setDraftStart(iso);
                        const dt = new Date(`${iso}T12:00:00`);
                        setViewMonth(new Date(dt.getFullYear(), dt.getMonth(), 1));
                      } else if (!v.trim()) {
                        setDraftStart('');
                      }
                    }}
                    placeholder="dd-mm-yyyy"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                  <Icons.Calendar className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">End Date</label>
                <div className="relative">
                  <input
                    value={endText}
                    onChange={(e) => {
                      const v = e.target.value;
                      setEndText(v);
                      const iso = parseDmy(v);
                      if (iso) {
                        setDraftRange('custom');
                        setDraftEnd(iso);
                      } else if (!v.trim()) {
                        setDraftEnd('');
                      }
                    }}
                    placeholder="dd-mm-yyyy"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                  <Icons.Calendar className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                </div>
              </div>
            </div>

            {/* Calendar Header */}
            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400">{monthLabel}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  title="Previous month"
                >
                  <Icons.ChevronRight className="h-3.5 w-3.5 rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  title="Next month"
                >
                  <Icons.ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Calendar Grid */}
            <div className="mt-2 grid grid-cols-7 gap-y-1 text-center text-xs">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <div key={d} className="py-1 text-[11px] font-semibold text-slate-400">{d}</div>
              ))}
              {calendarDays.map((ymd, idx) => {
                if (!ymd) return <div key={`empty-${idx}`} />;
                const dayNum = Number(ymd.slice(8, 10));
                const isStart = draftStart === ymd;
                const isEnd = draftEnd === ymd;
                const inBetween = !!(draftStart && draftEnd && ymd > draftStart && ymd < draftEnd);
                return (
                  <button
                    key={ymd}
                    type="button"
                    onClick={() => pickDay(ymd)}
                    className={`mx-auto flex h-7 w-7 items-center justify-center rounded-lg text-xs font-medium transition ${
                      isStart || isEnd
                        ? 'bg-brand-600 font-bold text-white shadow-xs'
                        : inBetween
                          ? 'bg-brand-50 font-semibold text-brand-700'
                          : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {dayNum}
                  </button>
                );
              })}
            </div>

            {/* Footer */}
            <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={apply}
                className="rounded-xl bg-brand-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

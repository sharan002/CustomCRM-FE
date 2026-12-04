import React, { useState, useEffect, useCallback } from 'react';
import { apiService } from '../lib/api';
import { Icons } from '../components/Icons';

import { workspaceTimezone } from '../lib/tz';

// Follows the workspace timezone (backend TIMEZONE) instead of a hard-coded zone. Read at call time, never cached.
const tzNow = () => workspaceTimezone();

interface Totals {
  presentDays: number;
  lateDays: number;
  lateMinutes: number;
  leaveDays: number;
  absentDays: number;
  workingDays: number;
  holidayDays: number;
  workedMinutes: number;
}

interface OverviewRow {
  _id: string;
  username: string;
  userNumber: string;
  shiftStart: string;
  shiftEnd: string;
  role?: string;
  totals: Totals;
  today: { status: string; loginTime: string | null; logoutTime: string | null; lateMinutes: number } | null;
}

interface CalendarDay {
  date: string;
  status: 'present' | 'leave' | 'holiday' | 'absent' | 'upcoming' | 'none';
  lateMinutes: number;
  holidayWork: boolean; // attended on a Sunday / holiday
  holidayName: string | null;
}

interface DayRow {
  date: string;
  status: 'present' | 'leave' | 'holiday' | 'absent' | 'off' | 'upcoming';
  loginTime: string | null;
  logoutTime: string | null;
  lateMinutes: number;
  workedMinutes: number | null;
  shiftStart: string;
  source: 'whatsapp' | 'manual' | null;
  autoClosed?: boolean;
  holidayName?: string | null;
}

const currentMonth = () => new Date().toLocaleDateString('en-CA', { timeZone: tzNow() }).slice(0, 7);

const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
};

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { timeZone: tzNow(), hour: '2-digit', minute: '2-digit', hour12: true }) : '—';

const toHHmm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: tzNow(), hour: '2-digit', minute: '2-digit', hour12: false }) : '';

const fmtDur = (mins: number | null | undefined) => {
  if (mins == null) return '—';
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
};

const fmtDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });

const fmtShift = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return '—';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
};

const STATUS_STYLES: Record<string, string> = {
  present: 'bg-emerald-100 text-emerald-700',
  leave: 'bg-red-100 text-red-700',
  absent: 'bg-orange-100 text-orange-700',
  holiday: 'bg-sky-100 text-sky-700',
  off: 'bg-slate-100 text-slate-500',
  upcoming: 'bg-slate-100 text-slate-400',
};

const weekdayShort = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });

// Calendar cell look per day type. "holidayWork" (attended on a Sunday/holiday) is purple.
const calendarCell = (d: CalendarDay): { code: string; label: string; cls: string } => {
  if (d.holidayWork) return { code: 'P', label: `Worked on ${d.holidayName || 'holiday'}`, cls: 'bg-purple-100 border-purple-300 text-purple-700' };
  switch (d.status) {
    case 'present':
      return d.lateMinutes > 0
        ? { code: 'LT', label: `Late by ${fmtDur(d.lateMinutes)}`, cls: 'bg-yellow-100 border-yellow-300 text-yellow-700' }
        : { code: 'P', label: 'Present', cls: 'bg-emerald-100 border-emerald-300 text-emerald-700' };
    case 'leave':
      return { code: 'L', label: 'Leave / absent', cls: 'bg-red-100 border-red-300 text-red-700' };
    case 'absent':
      return { code: 'M', label: 'Logout missed', cls: 'bg-orange-100 border-orange-300 text-orange-700' };
    case 'holiday':
      return { code: 'H', label: d.holidayName || 'Holiday', cls: 'bg-sky-100 border-sky-300 text-sky-700' };
    default:
      return { code: '–', label: d.status === 'upcoming' ? 'Upcoming' : 'Not joined yet', cls: 'bg-slate-50 border-slate-200 text-slate-300' };
  }
};

const CALENDAR_LEGEND = [
  { code: 'P', label: 'Present', cls: 'bg-emerald-100 border-emerald-300 text-emerald-700' },
  { code: 'LT', label: 'Late', cls: 'bg-yellow-100 border-yellow-300 text-yellow-700' },
  { code: 'L', label: 'Leave', cls: 'bg-red-100 border-red-300 text-red-700' },
  { code: 'H', label: 'Holiday / Sunday', cls: 'bg-sky-100 border-sky-300 text-sky-700' },
  { code: 'P', label: 'Worked on holiday', cls: 'bg-purple-100 border-purple-300 text-purple-700' },
  { code: 'M', label: 'Logout missed', cls: 'bg-orange-100 border-orange-300 text-orange-700' },
];

const AttendanceCalendar = ({ calendar, totals }: { calendar: CalendarDay[]; totals: Totals }) => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: tzNow() });
  const holidayWorked = calendar.filter((d) => d.holidayWork).length;
  const summary = [
    { label: 'Total days', value: calendar.length },
    { label: 'Working days', value: totals.workingDays },
    { label: 'Present days', value: totals.presentDays },
    { label: 'Leave', value: totals.leaveDays },
    { label: 'Late coming', value: totals.lateDays },
    ...(holidayWorked ? [{ label: 'Holiday work', value: holidayWorked }] : []),
    ...(totals.absentDays ? [{ label: 'Logout missed', value: totals.absentDays }] : []),
  ];

  return (
    <div className="space-y-3">
      <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))' }}>
        {calendar.map((d) => {
          const c = calendarCell(d);
          return (
            <div
              key={d.date}
              title={`${fmtDay(d.date)} · ${c.label}`}
              className={`border rounded-lg py-1 text-center leading-tight ${c.cls} ${d.date === today ? 'ring-2 ring-blue-500' : ''}`}
            >
              <div className="text-[11px] font-black">{Number(d.date.slice(8))}</div>
              <div className="text-[9px] font-semibold uppercase opacity-70">{weekdayShort(d.date)}</div>
              <div className="text-xs font-black">{c.code}</div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {CALENDAR_LEGEND.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className={`inline-block w-4 h-4 rounded border text-[8px] font-black leading-[14px] text-center ${l.cls}`}>{l.code}</span>
            {l.label}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600 pt-1">
        {summary.map((s) => (
          <span key={s.label}>
            {s.label} : <span className="font-black text-slate-800">{s.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

const StatCard = ({ label, value, sub, tone = 'slate' }: { label: string; value: string | number; sub?: string; tone?: string }) => (
  <div className="bg-white rounded-xl border border-slate-200 p-4">
    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{label}</div>
    <div className={`text-2xl font-black mt-1 text-${tone}-600`}>{value}</div>
    {sub && <div className="text-xs text-slate-400 mt-0.5">{sub}</div>}
  </div>
);

const MonthPicker = ({ month, onChange }: { month: string; onChange: (m: string) => void }) => (
  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-1 py-1">
    <button onClick={() => onChange(shiftMonth(month, -1))} className="p-1.5 hover:bg-slate-100 rounded-md rotate-180">
      <Icons.ChevronRight className="w-4 h-4 text-slate-600" />
    </button>
    <span className="text-sm font-bold text-slate-700 min-w-[130px] text-center">{monthLabel(month)}</span>
    <button
      onClick={() => onChange(shiftMonth(month, 1))}
      disabled={month >= currentMonth()}
      className="p-1.5 hover:bg-slate-100 rounded-md disabled:opacity-30"
    >
      <Icons.ChevronRight className="w-4 h-4 text-slate-600" />
    </button>
  </div>
);

const EditDayModal = ({
  day,
  onClose,
  onSave,
  onClear,
  saving,
  error,
  defaultLogout,
}: {
  day: DayRow;
  defaultLogout: string;
  onClose: () => void;
  onSave: (v: { status: string; loginTime: string; logoutTime: string }) => void;
  onClear: () => void;
  saving: boolean;
  error: string;
}) => {
  const [status, setStatus] = useState<string>(['present', 'holiday', 'absent'].includes(day.status) ? day.status : 'leave');
  const [loginTime, setLoginTime] = useState(toHHmm(day.loginTime) || day.shiftStart || '09:30');
  const [logoutTime, setLogoutTime] = useState(toHHmm(day.logoutTime));
  const changeStatus = (next: string) => {
    setStatus(next);
    // Fixing a missed logout: fill in the employee's usual logout time.
    if (next === 'present' && !logoutTime) setLogoutTime(defaultLogout || '18:00');
  };
  const inputCls = 'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-lg font-black text-slate-800">Edit {fmtDay(day.date)}</h2>
          <button onClick={onClose} disabled={saving} className="p-2 hover:bg-slate-100 rounded-full">
            <Icons.X className="w-5 h-5 text-slate-500" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 font-semibold">{error}</div>}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Status</label>
            <select value={status} onChange={(e) => changeStatus(e.target.value)} className={inputCls}>
              <option value="present">Present</option>
              <option value="leave">Leave</option>
              <option value="absent">Logout missed</option>
              <option value="holiday">Holiday (not counted as leave)</option>
            </select>
          </div>
          {status === 'present' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Login</label>
                <input type="time" value={loginTime} onChange={(e) => setLoginTime(e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Logout</label>
                <input type="time" value={logoutTime} onChange={(e) => setLogoutTime(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}
        </div>
        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-between gap-3">
          <button onClick={onClear} disabled={saving} className="px-3 py-2 text-red-600 text-sm font-bold hover:bg-red-50 rounded-lg disabled:opacity-50">
            Clear entry
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} disabled={saving} className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-200 rounded-lg disabled:opacity-50">
              Cancel
            </button>
            <button
              onClick={() => onSave({ status, loginTime, logoutTime })}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white font-black rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const HolidaysModal = ({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) => {
  const [year, setYear] = useState(currentMonth().slice(0, 4));
  const [list, setList] = useState<{ date: string; name: string }[]>([]);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiService.getHolidays(year);
      if (res.success) setList(res.holidays);
    } catch {
      setList([]);
    }
  }, [year]);

  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!date) return;
    setBusy(true);
    setError('');
    try {
      await apiService.addHoliday(date, name.trim() || 'Holiday');
      setDate('');
      setName('');
      await load();
      onChanged();
    } catch (e: any) {
      setError(e.message || 'Failed to add holiday');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (d: string) => {
    setBusy(true);
    try {
      await apiService.deleteHoliday(d);
      await load();
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const inputCls = 'px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[85vh]">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-800">Company Holidays</h2>
            <p className="text-xs text-slate-400">Holidays apply to every employee and are not counted as leave.</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full">
            <Icons.X className="w-5 h-5 text-slate-500" />
          </button>
        </div>
        <div className="p-5 space-y-3 border-b border-slate-100">
          {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 font-semibold">{error}</div>}
          <div className="flex gap-2">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. Diwali)" className={`${inputCls} flex-1 min-w-0`} />
          </div>
          <button onClick={add} disabled={busy || !date} className="w-full px-4 py-2 bg-blue-600 text-white font-black rounded-lg hover:bg-blue-700 disabled:opacity-50">
            Add holiday
          </button>
        </div>
        <div className="px-5 pt-3 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Holidays in {year}</span>
          <div className="flex items-center gap-1">
            <button onClick={() => setYear(String(Number(year) - 1))} className="p-1 hover:bg-slate-100 rounded rotate-180"><Icons.ChevronRight className="w-4 h-4 text-slate-500" /></button>
            <button onClick={() => setYear(String(Number(year) + 1))} className="p-1 hover:bg-slate-100 rounded"><Icons.ChevronRight className="w-4 h-4 text-slate-500" /></button>
          </div>
        </div>
        <div className="p-5 pt-2 overflow-y-auto divide-y divide-slate-100">
          {list.length === 0 ? (
            <div className="text-center py-6 text-slate-400 italic text-sm">No holidays set</div>
          ) : list.map((h) => (
            <div key={h.date} className="flex items-center justify-between py-2.5">
              <div>
                <div className="text-sm font-semibold text-slate-700">{h.name}</div>
                <div className="text-xs text-slate-400">{fmtDay(h.date)} {h.date.slice(0, 4)}</div>
              </div>
              <button onClick={() => remove(h.date)} disabled={busy} className="p-2 hover:bg-red-50 text-red-500 rounded-lg disabled:opacity-50" title="Remove holiday">
                <Icons.Trash className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const AddStaffModal = ({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) => {
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [shiftStart, setShiftStart] = useState('09:30');
  const [shiftEnd, setShiftEnd] = useState('18:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiService.getStaff()
      .then((res) => { if (res.success) setStaff(res.staff.filter((u) => u.role !== 'employee' && !u.attendanceEnabled)); })
      .catch(() => setStaff([]))
      .finally(() => setLoading(false));
  }, []);

  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      for (const id of picked) {
        await apiService.updateStaff(id, { attendanceEnabled: true, shiftStart, shiftEnd });
      }
      onAdded();
      onClose();
    } catch (e: any) {
      setError(e.message || 'Failed to add staff');
      setSaving(false);
    }
  };

  const inputCls = 'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[85vh]">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-800">Add existing staff</h2>
            <p className="text-xs text-slate-400">Track attendance for Users, HR and Admins. Their role and login are unchanged.</p>
          </div>
          <button onClick={onClose} disabled={saving} className="p-2 hover:bg-slate-100 rounded-full">
            <Icons.X className="w-5 h-5 text-slate-500" />
          </button>
        </div>
        <div className="p-5 grid grid-cols-2 gap-3 border-b border-slate-100">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Login time</label>
            <input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Logout time</label>
            <input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} className={inputCls} />
          </div>
        </div>
        <div className="p-5 overflow-y-auto divide-y divide-slate-100 min-h-[120px]">
          {loading ? (
            <div className="text-center py-6 text-slate-400 text-sm">Loading…</div>
          ) : staff.length === 0 ? (
            <div className="text-center py-6 text-slate-400 italic text-sm">Everyone is already tracked</div>
          ) : staff.map((u) => (
            <label key={u._id} className="flex items-center gap-3 py-2.5 cursor-pointer">
              <input type="checkbox" checked={picked.has(u._id)} onChange={() => toggle(u._id)} className="w-4 h-4 rounded border-slate-300" />
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-700">{u.username}</div>
                <div className="text-xs text-slate-400">{u.userNumber}</div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-slate-100 text-slate-500">{u.role}</span>
            </label>
          ))}
        </div>
        <div className="p-5 border-t border-slate-100 bg-slate-50">
          {error && <div className="mb-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 font-semibold">{error}</div>}
          <button onClick={submit} disabled={saving || picked.size === 0 || !shiftStart || !shiftEnd} className="w-full px-4 py-2 bg-blue-600 text-white font-black rounded-lg hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Adding…' : `Add ${picked.size || ''} to Employees`}
          </button>
        </div>
      </div>
    </div>
  );
};

const EmployeeDetail = ({ employee, month, onBack, onMonthChange, onChanged }: { employee: OverviewRow; month: string; onBack: () => void; onMonthChange: (m: string) => void; onChanged: () => void }) => {
  const [data, setData] = useState<{ totals: Totals; days: DayRow[]; calendar: CalendarDay[] } | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<DayRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiService.getEmployeeAttendance(employee._id, month);
      if (res.success) setData({ totals: res.totals, days: res.days, calendar: res.calendar || [] });
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [employee._id, month]);

  useEffect(() => { load(); }, [load]);

  const save = async (v: { status: string; loginTime: string; logoutTime: string }) => {
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      await apiService.saveAttendanceDay(employee._id, { date: editing.date, ...v });
      setEditing(null);
      load();
      onChanged();
    } catch (e: any) {
      setError(e.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const clear = async () => {
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      await apiService.deleteAttendanceDay(employee._id, editing.date);
      setEditing(null);
      load();
      onChanged();
    } catch (e: any) {
      setError(e.message || 'Failed to clear');
    } finally {
      setSaving(false);
    }
  };

  const downloadReport = async () => {
    setDownloading(true);
    try {
      const { blob, filename } = await apiService.downloadAttendanceReport(employee._id, month);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      alert(e.message || 'Failed to download report');
    } finally {
      setDownloading(false);
    }
  };

  const t = data?.totals;
  const avgWorked = t && t.presentDays ? t.workedMinutes / t.presentDays : null;

  return (
    <div className="max-w-5xl mx-auto">
      <button onClick={onBack} className="flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-slate-800 mb-4">
        <Icons.ChevronRight className="w-4 h-4 rotate-180" /> All employees
      </button>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center font-black uppercase">{employee.username.charAt(0)}</div>
          <div>
            <h1 className="text-xl font-black text-slate-800">{employee.username}</h1>
            <p className="text-sm text-slate-500">{employee.userNumber} · {fmtShift(employee.shiftStart)} – {fmtShift(employee.shiftEnd)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={downloadReport}
            disabled={downloading}
            className="flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-3 py-2 rounded-lg font-bold text-sm hover:bg-slate-50 disabled:opacity-50"
          >
            <Icons.Download className="w-4 h-4" /> {downloading ? 'Preparing…' : 'Download PDF'}
          </button>
          <MonthPicker month={month} onChange={onMonthChange} />
        </div>
      </div>

      {loading && !data ? (
        <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-blue-600/20 border-t-blue-600 rounded-full animate-spin" /></div>
      ) : !data || !t ? (
        <div className="text-center py-20 text-slate-400 italic">Could not load attendance</div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mb-5">
            <StatCard label="Days worked" value={t.presentDays} sub={`of ${t.workingDays} working days`} tone="emerald" />
            <StatCard label="Leaves taken" value={t.leaveDays} sub={t.holidayDays ? `${t.holidayDays} holiday(s) excluded` : undefined} tone="red" />
            <StatCard label="Logout missed" value={t.absentDays} sub="forgot to log out" tone="orange" />
            <StatCard label="Late arrivals" value={t.lateDays} sub={`${fmtDur(t.lateMinutes)} total late`} tone="amber" />
            <StatCard label="Hours worked" value={fmtDur(t.workedMinutes)} sub={avgWorked != null ? `avg ${fmtDur(avgWorked)} / day` : undefined} tone="indigo" />
          </div>

          {data.calendar.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm mb-5 overflow-hidden">
              <button onClick={() => setCalendarOpen((o) => !o)} className="w-full flex items-center justify-between px-5 py-3 hover:bg-slate-50">
                <span className="text-sm font-black text-slate-700">Monthly calendar · {monthLabel(month)}</span>
                <Icons.ChevronRight className={`w-4 h-4 text-slate-500 transition-transform ${calendarOpen ? 'rotate-90' : ''}`} />
              </button>
              {calendarOpen && (
                <div className="px-5 pb-5 pt-1">
                  <AttendanceCalendar calendar={data.calendar} totals={t} />
                </div>
              )}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {['Date', 'Status', 'Login', 'Logout', 'Late by', 'Worked', ''].map((h, i) => (
                      <th key={i} className="px-4 py-3 text-[11px] font-bold text-slate-400 uppercase tracking-widest text-left">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.days.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400 italic">No attendance recorded this month</td></tr>
                  ) : data.days.map((d) => (
                    <tr key={d.date} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-semibold text-slate-700">{fmtDay(d.date)}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase ${STATUS_STYLES[d.status]}`}>
                          {d.status === 'off' ? 'Weekly off' : d.status === 'absent' ? 'Logout missed' : d.status}
                        </span>
                        {d.holidayName && <span className="ml-2 text-xs text-slate-400">{d.holidayName}</span>}
                        {d.source === 'manual' && <span className="ml-2 text-[10px] text-slate-400 font-bold uppercase">edited</span>}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{fmtTime(d.loginTime)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {d.status === 'absent' && d.loginTime && !d.logoutTime ? <span className="text-orange-600 font-semibold">missed</span> : d.loginTime && !d.logoutTime ? <span className="text-amber-600 font-semibold">not logged out</span> : fmtTime(d.logoutTime)}
                        {d.autoClosed && <span className="ml-2 text-[10px] text-slate-400 font-bold uppercase">auto</span>}
                      </td>
                      <td className={`px-4 py-3 text-sm font-semibold ${d.lateMinutes > 0 ? 'text-amber-600' : 'text-slate-400'}`}>
                        {d.status === 'present' ? (d.lateMinutes > 0 ? fmtDur(d.lateMinutes) : 'On time') : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{fmtDur(d.workedMinutes)}</td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => { setError(''); setEditing(d); }} className="p-2 hover:bg-blue-50 text-blue-600 rounded-lg" title="Edit day">
                          <Icons.Edit className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {editing && <EditDayModal day={editing} defaultLogout={employee.shiftEnd} onClose={() => setEditing(null)} onSave={save} onClear={clear} saving={saving} error={error} />}
    </div>
  );
};

const EmployeesView: React.FC = () => {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<OverviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showHolidays, setShowHolidays] = useState(false);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [holidayTick, setHolidayTick] = useState(0);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiService.getAttendanceOverview(month);
      setRows(res.employees);
    } catch (e: any) {
      setRows([]);
      setLoadError(e.message || 'Failed to load employee attendance');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => { load(); }, [load]);

  const selected = rows.find((r) => r._id === selectedId) || null;

  const todayBadge = (r: OverviewRow) => {
    const t = r.today;
    if (!t || t.status !== 'present' || !t.loginTime) return <span className="text-xs font-bold text-slate-400">Not in yet</span>;
    return (
      <div className="text-xs">
        <span className={`font-black ${t.logoutTime ? 'text-slate-500' : 'text-emerald-600'}`}>{t.logoutTime ? 'Logged out' : 'In office'}</span>
        <span className="text-slate-400"> · {fmtTime(t.loginTime)}{t.logoutTime ? ` – ${fmtTime(t.logoutTime)}` : ''}</span>
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      {selected ? (
        <EmployeeDetail key={`${selected._id}-${holidayTick}`} employee={selected} month={month} onBack={() => { setSelectedId(null); load(); }} onMonthChange={setMonth} onChanged={load} />
      ) : (
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h1 className="text-xl font-black text-slate-800">Employees</h1>
              <p className="text-sm text-slate-500 mt-0.5">
                {loading
                  ? 'Loading employee attendance…'
                  : loadError
                    ? 'Could not load employee attendance'
                    : `${rows.length} employee${rows.length !== 1 ? 's' : ''} · add more with Add staff, or create them in User Management with the Employee role`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setShowAddStaff(true)} className="flex items-center gap-2 bg-blue-600 text-white px-3 py-2 rounded-lg font-bold text-sm hover:bg-blue-700">
                <Icons.Plus className="w-4 h-4" /> Add staff
              </button>
              <button onClick={() => setShowHolidays(true)} className="flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-3 py-2 rounded-lg font-bold text-sm hover:bg-slate-50">
                <Icons.Calendar className="w-4 h-4" /> Holidays
              </button>
              <MonthPicker month={month} onChange={setMonth} />
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-blue-600/20 border-t-blue-600 rounded-full animate-spin" /></div>
          ) : loadError ? (
            <div className="text-center py-20">
              <p className="text-sm font-semibold text-red-600">{loadError}</p>
              <button onClick={load} className="mt-3 text-sm font-bold text-blue-600 hover:text-blue-700">Try again</button>
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-20 text-slate-400 italic">No employees yet</div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px]">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {['Employee', 'Shift', 'Today', 'Worked', 'Late (days / total)', 'Leaves', 'Logout missed'].map((h) => (
                        <th key={h} className="px-5 py-3 text-[11px] font-bold text-slate-400 uppercase tracking-widest text-left">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r._id} onClick={() => setSelectedId(r._id)} className="hover:bg-slate-50 cursor-pointer transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-xs font-black uppercase shrink-0">{r.username.charAt(0)}</div>
                            <div>
                              <div className="font-semibold text-slate-800 text-sm">{r.username}</div>
                              <div className="text-xs text-slate-400">{r.userNumber}{r.role && r.role !== 'employee' ? ` · ${r.role}` : ''}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-600">{fmtShift(r.shiftStart)} – {fmtShift(r.shiftEnd)}</td>
                        <td className="px-5 py-4">{todayBadge(r)}</td>
                        <td className="px-5 py-4 text-sm font-semibold text-emerald-600">{r.totals.presentDays} <span className="text-slate-400 font-normal">/ {r.totals.workingDays}</span></td>
                        <td className="px-5 py-4 text-sm text-amber-600 font-semibold">
                          {r.totals.lateDays} <span className="text-slate-400 font-normal">/ {fmtDur(r.totals.lateMinutes)}</span>
                        </td>
                        <td className="px-5 py-4 text-sm font-semibold text-red-600">{r.totals.leaveDays}</td>
                        <td className="px-5 py-4 text-sm font-semibold text-orange-600">{r.totals.absentDays}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
      {showAddStaff && <AddStaffModal onClose={() => setShowAddStaff(false)} onAdded={load} />}
      {showHolidays && <HolidaysModal onClose={() => setShowHolidays(false)} onChanged={() => { load(); setHolidayTick((n) => n + 1); }} />}
    </div>
  );
};

export default EmployeesView;

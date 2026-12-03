import React, { useEffect, useRef, useState } from 'react';
import { Spinner } from './ui';
import { Icons } from './Icons';
import type { AiMessage } from '../types';

/** Simple chat transcript + input, used by the AI views. `onSend` should resolve once the reply is in `messages`. */
export const ChatPanel: React.FC<{
  messages: AiMessage[]; onSend?: (text: string) => Promise<void>; disabled?: boolean; placeholder?: string; height?: string; empty?: string;
}> = ({ messages, onSend, disabled, placeholder = 'Type your reply…', height = 'h-[420px]', empty }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length, busy]);

  const send = async () => {
    const t = text.trim(); if (!t || busy || !onSend) return;
    setText(''); setBusy(true);
    try { await onSend(t); } finally { setBusy(false); }
  };
  const visible = messages.filter((m) => m.role !== 'system');

  return (
    <div className="flex flex-col">
      <div className={`${height} space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3`}>
        {visible.length === 0 && <p className="py-8 text-center text-sm text-slate-400">{empty || 'No messages yet.'}</p>}
        {visible.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.role === 'user' ? 'bg-brand-600 text-white' : 'bg-white text-slate-800 shadow-sm'}`}>{m.content}</div>
          </div>
        ))}
        {busy && <div className="flex"><div className="rounded-2xl bg-white px-4 py-2 shadow-sm"><Spinner className="h-4 w-4" /></div></div>}
        <div ref={end} />
      </div>
      {onSend && (
        <div className="mt-2 flex gap-2">
          <textarea className="input h-12 resize-none" placeholder={placeholder} value={text} disabled={disabled || busy} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <button className="btn-primary" onClick={send} disabled={disabled || busy || !text.trim()}><Icons.Send className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
};

/** Schedule editor shared by Review Meeting and Sales Training settings. */
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DayPicker: React.FC<{ value: number[]; onChange: (v: number[]) => void }> = ({ value, onChange }) => (
  <div className="flex flex-wrap gap-1">
    {DAYS.map((d, i) => (
      <button key={d} type="button" onClick={() => onChange(value.includes(i) ? value.filter((x) => x !== i) : [...value, i].sort())}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold ${value.includes(i) ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>{d}</button>
    ))}
  </div>
);

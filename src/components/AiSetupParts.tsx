import React from 'react';
import { Badge } from './ui';
import type { ConfigChange, EditableSetup } from '../types';

const KIND = {
  add: { sign: '+', cls: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500' },
  remove: { sign: '−', cls: 'bg-red-50 text-red-800', dot: 'bg-red-500' },
  change: { sign: '~', cls: 'bg-slate-50 text-slate-700', dot: 'bg-brand-500' },
} as const;

/** Readable diff of a proposed configuration change, grouped by area (Pipeline, Fields, Wording …). */
export const ChangeList: React.FC<{ changes: ConfigChange[] }> = ({ changes }) => {
  if (!changes.length) return <p className="text-sm text-slate-500">No changes.</p>;
  const areas = [...new Set(changes.map((c) => c.area))];
  return (
    <div className="space-y-3">
      {areas.map((a) => (
        <div key={a}>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">{a}</p>
          <ul className="space-y-1">
            {changes.filter((c) => c.area === a).map((c, i) => (
              <li key={i} className={`flex items-start gap-2 rounded-md px-2 py-1 text-sm ${KIND[c.kind].cls}`}>
                <span className="mt-0.5 w-3 shrink-0 text-center font-bold" aria-label={c.kind}>{KIND[c.kind].sign}</span>
                <span>{c.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

const TYPE_LABEL: Record<string, string> = { open: 'open', won: 'won', lost: 'lost', junk: 'junk' };

/** A whole CRM setup (modules, menus, pipeline, fields, wording, lists), as shown in the onboarding preview. */
export const SetupPreview: React.FC<{ setup: EditableSetup }> = ({ setup }) => (
  <div className="space-y-5">
    {(setup.modules || []).length > 0 && (
      <section>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Modules — each gets its own menu, list and form</h4>
        <div className="grid gap-2 sm:grid-cols-2">
          {setup.modules!.map((m) => (
            <div key={m.key || m.label} className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-sm font-semibold text-slate-800">{m.label}{!m.roles.includes('user') ? <span className="ml-2 text-[11px] font-medium text-slate-400">admins{m.roles.includes('hr') ? ' & HR' : ''} only</span> : null}</p>
              <p className="mt-0.5 text-xs text-slate-500">{m.fields.map((f) => f.label).join(' · ')}</p>
            </div>
          ))}
        </div>
      </section>
    )}

    <section>
      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Pipeline</h4>
      <div className="flex flex-wrap items-center gap-1.5">
        {setup.stages.map((s, i) => (
          <React.Fragment key={s.key || i}>
            {i > 0 && <span className="text-slate-300">→</span>}
            <span title={TYPE_LABEL[s.type]}><Badge color={s.color}>{s.label}</Badge></span>
          </React.Fragment>
        ))}
      </div>
    </section>

    <section>
      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Wording</h4>
      <div className="grid gap-2 text-sm sm:grid-cols-3">
        {([['lead', 'A lead is called'], ['leads', 'Plural'], ['product', 'What you sell'], ['purchased', 'Won deals'], ['rep', 'Sales person']] as const).map(([k, l]) => (
          <div key={k} className="rounded-lg bg-slate-50 px-3 py-2"><p className="text-[11px] text-slate-400">{l}</p><p className="font-semibold text-slate-800">{setup.labels[k]}</p></div>
        ))}
      </div>
    </section>

    <section>
      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Fields on every {setup.labels.lead.toLowerCase()}</h4>
      {setup.customFields.length === 0 ? <p className="text-sm text-slate-500">Only the standard fields (name, phone, email, source …).</p> : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 font-semibold">Field</th><th className="px-3 py-2 font-semibold">Type</th><th className="px-3 py-2 font-semibold">Choices</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {setup.customFields.map((f) => (
                <tr key={f.key || f.label}>
                  <td className="px-3 py-2 font-medium text-slate-800">{f.label}{f.required && <span className="text-red-500"> *</span>}{f.section && <span className="ml-2 text-xs text-slate-400">{f.section}</span>}</td>
                  <td className="px-3 py-2 text-slate-600">{f.type}</td>
                  <td className="px-3 py-2 text-slate-600">{f.options.join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>

    <div className="grid gap-4 sm:grid-cols-3">
      {([['sources', 'Lead sources'], ['products', 'Products / services'], ['lostReasons', 'Lost reasons']] as const).map(([k, l]) => (
        <section key={k}>
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">{l}</h4>
          {setup[k].length ? <div className="flex flex-wrap gap-1">{setup[k].map((x) => <span key={x} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{x}</span>)}</div> : <p className="text-sm text-slate-400">—</p>}
        </section>
      ))}
    </div>
  </div>
);

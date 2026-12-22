import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Lead } from '../types';

type Group = { _id: string; name: string; createdBy: string };
type Member = Pick<Lead, '_id' | 'name' | 'phone' | 'assignedTo'>;

const button = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50';
const input = 'min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm';

export default function LeadGroupsView() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Member[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);

  const refreshGroups = async () => {
    setGroups((await api.get<{ groups: Group[] }>('/lead-groups')).groups);
  };
  const showError = (err: unknown) => setError(err instanceof Error ? err.message : 'Request failed');
  useEffect(() => { void refreshGroups().catch(showError); }, []);

  const path = `/lead-groups/${selected}`;
  const refreshMembers = async (groupPath: string) => {
    setMembers((await api.get<{ leads: Member[] }>(`${groupPath}/members`)).leads);
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (err) { showError(err); }
    finally { setBusy(false); }
  };
  const choose = (group?: Group) => {
    setSelected(group?._id ?? '');
    setName(group?.name ?? '');
    setMembers([]);
    setSearch('');
    setResults([]);
    setSearched(false);
  };

  return (
    <section className="space-y-4 p-4 md:p-6">
      <h1 className="text-2xl font-bold text-slate-900">Lead Groups</h1>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="space-y-2 rounded-xl border bg-white p-4" aria-label="Lead groups">
          <button className={button} disabled={busy} onClick={() => { setError(''); choose(); }}>New group</button>
          {groups.map(group => (
            <button key={group._id} className={`${button} block w-full text-left`} aria-pressed={selected === group._id}
              disabled={busy} onClick={() => void run(async () => { choose(group); await refreshMembers(`/lead-groups/${group._id}`); })}>
              <span className="block break-words">{group.name}</span>
              <span className="text-xs text-slate-500">{group.createdBy}</span>
            </button>
          ))}
        </aside>
        <div className="space-y-4 rounded-xl border bg-white p-4">
          <form className="flex flex-wrap gap-2" onSubmit={event => {
            event.preventDefault();
            void run(async () => {
              if (selected) {
                const { group } = await api.put<{ group: Group }>(path, { name });
                setName(group.name);
              } else {
                const { group } = await api.post<{ group: Group }>('/lead-groups', { name });
                choose(group);
              }
              await refreshGroups();
            });
          }}>
            <input className={input} aria-label="Group name" placeholder="Group name" maxLength={100} value={name} disabled={busy} onChange={event => setName(event.target.value)} required />
            <button className={button} disabled={busy || !name.trim()}>{selected ? 'Save name' : 'Create group'}</button>
            {selected && <button type="button" className={`${button} text-red-700`} disabled={busy} onClick={() => {
              if (!window.confirm('Delete this group? Its leads will stay in the CRM.')) return;
              void run(async () => { await api.del(path); choose(); await refreshGroups(); });
            }}>Delete group</button>}
          </form>
          {selected && <>
            <form className="flex flex-wrap gap-2" onSubmit={event => {
              event.preventDefault();
              void run(async () => {
                const { leads } = await api.queryLeads({ search: search.trim(), limit: 20, includeStats: false });
                setResults(leads);
                setSearched(true);
              });
            }}>
              <input className={input} aria-label="Find leads to add" placeholder="Find leads to add" value={search} disabled={busy} onChange={event => { setSearch(event.target.value); setResults([]); setSearched(false); }} />
              <button className={button} disabled={busy || !search.trim()}>Search</button>
            </form>
            {searched && <ul className="divide-y rounded-lg border px-3" aria-label="Search results">
              {results.length === 0 && <li className="py-2 text-sm text-slate-500">No leads found.</li>}
              {results.map(lead => {
                const added = members.some(member => member._id === lead._id);
                return <li key={lead._id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>{lead.name} · {lead.phone}</span>
                  <button className={button} disabled={busy || added} onClick={() => void run(async () => {
                    await api.post(`${path}/members`, { leadIds: [lead._id] });
                    await refreshMembers(path);
                  })}>{added ? 'Added' : 'Add'}</button>
                </li>;
              })}
            </ul>}
            <h2 className="font-semibold">Members</h2>
            {members.length === 0 && !busy && <p className="text-sm text-slate-500">No visible members in this group.</p>}
            <ul className="divide-y">
              {members.map(lead => <li key={lead._id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{lead.name} · {lead.phone}{lead.assignedTo && ` · ${lead.assignedTo}`}</span>
                <button className={button} disabled={busy} onClick={() => void run(async () => {
                  await api.del(`${path}/members/${lead._id}`);
                  await refreshMembers(path);
                })}>Remove</button>
              </li>)}
            </ul>
          </>}
        </div>
      </div>
    </section>
  );
}

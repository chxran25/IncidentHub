import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, Card, ErrorMessage, PageLoader, SeverityBadge, StatusBadge, inputClass } from '../components/ui.jsx';
import { STATUS_LABELS, formatDateTime, formatDuration, timeAgo, transitionLabel } from '../lib/format.js';

function TimelineEntry({ entry }) {
  const text = {
    created: 'reported the incident',
    status_change: (
      <>moved it from <b>{STATUS_LABELS[entry.from]}</b> to <b>{STATUS_LABELS[entry.to]}</b></>
    ),
    update: 'edited the incident',
    note: 'added a note',
  }[entry.type];

  return (
    <li className="relative pb-5 pl-6 last:pb-0">
      <span className="absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full bg-slate-400 ring-4 ring-white" />
      <p className="text-sm text-slate-700">
        <span className="font-medium text-slate-900">{entry.author?.name ?? 'Someone'}</span> {text}
        <span className="ml-2 text-xs text-slate-400" title={formatDateTime(entry.at)}>{timeAgo(entry.at)}</span>
      </p>
      {entry.message && entry.type !== 'created' && (
        <p className="mt-1 whitespace-pre-wrap rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">{entry.message}</p>
      )}
    </li>
  );
}

export function IncidentDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { data, isPending, error } = useQuery({ queryKey: ['incident', id], queryFn: () => api.incidents.get(id) });
  const users = useQuery({ queryKey: ['assignable'], queryFn: api.users.assignable, enabled: can('responder') });

  // Every mutation returns the updated incident: put it straight into the cache
  // (no extra refetch) and mark lists + dashboard as stale.
  const onSuccess = ({ incident }) => {
    queryClient.setQueryData(['incident', id], { incident });
    queryClient.invalidateQueries({ queryKey: ['incidents'] });
    queryClient.invalidateQueries({ queryKey: ['stats'] });
  };

  const changeStatus = useMutation({
    mutationFn: (status) => api.incidents.changeStatus(id, { status, message: statusMessage || undefined }),
    onSuccess: (res) => { onSuccess(res); setStatusMessage(''); },
    // 409 = someone else changed it first: refetch so the buttons are right again.
    onError: (err) => err.status === 409 && queryClient.invalidateQueries({ queryKey: ['incident', id] }),
  });
  const addNote = useMutation({
    mutationFn: () => api.incidents.addNote(id, { message: note }),
    onSuccess: (res) => { onSuccess(res); setNote(''); },
  });
  const update = useMutation({ mutationFn: (body) => api.incidents.update(id, body), onSuccess });
  const remove = useMutation({
    mutationFn: () => api.incidents.remove(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['incident', id] });
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      navigate('/incidents');
    },
  });

  if (isPending) return <PageLoader />;
  if (error) return <ErrorMessage error={error} />;
  const incident = data.incident;
  const canAct = can('responder');
  const resolvedIn = incident.resolvedAt
    ? Math.round((new Date(incident.resolvedAt) - new Date(incident.createdAt)) / 60000)
    : null;

  return (
    <div className="space-y-4">
      <Link to="/incidents" className="text-sm text-slate-600 hover:text-slate-900">← All incidents</Link>

      <div className="flex flex-wrap items-start gap-3">
        <SeverityBadge severity={incident.severity} />
        <h1 className="flex-1 text-2xl font-semibold leading-tight">{incident.title}</h1>
        <StatusBadge status={incident.status} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <h2 className="mb-2 font-semibold">Description</h2>
            <p className="whitespace-pre-wrap text-sm text-slate-700">{incident.description || <span className="text-slate-400">No description.</span>}</p>
          </Card>

          {canAct && (
            <Card>
              <h2 className="mb-3 font-semibold">Next step</h2>
              {/* Only the moves the server says are legal (allowedNext) get a button. */}
              <input
                className={`${inputClass} mb-3`}
                placeholder="Optional: what changed? (added to the timeline)"
                value={statusMessage}
                onChange={(e) => setStatusMessage(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {incident.allowedNext.map((to) => (
                  <Button
                    key={to}
                    variant={to === 'resolved' ? 'primary' : 'secondary'}
                    disabled={changeStatus.isPending}
                    onClick={() => changeStatus.mutate(to)}
                  >
                    {transitionLabel(incident.status, to)}
                  </Button>
                ))}
              </div>
              {changeStatus.error && <div className="mt-3"><ErrorMessage error={changeStatus.error} /></div>}
            </Card>
          )}

          <Card>
            <h2 className="mb-4 font-semibold">Timeline</h2>
            <ol className="border-l border-slate-200 pl-0 [&>li]:-ml-[5px]">
              {incident.timeline.map((entry, i) => <TimelineEntry key={i} entry={entry} />)}
            </ol>
            {canAct && (
              <form
                className="mt-5 space-y-2 border-t border-slate-100 pt-4"
                onSubmit={(e) => { e.preventDefault(); addNote.mutate(); }}
              >
                <textarea className={inputClass} rows={2} placeholder="Add a note…" value={note} onChange={(e) => setNote(e.target.value)} />
                <ErrorMessage error={addNote.error} />
                <div className="flex justify-end">
                  <Button type="submit" variant="secondary" disabled={!note.trim() || addNote.isPending}>Add note</Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        <Card className="h-fit space-y-4 text-sm">
          <div>
            <p className="text-slate-500">Service</p>
            <p className="font-mono">{incident.service?.name ?? '(deleted)'}</p>
            {incident.service?.ownerTeam && <p className="text-xs text-slate-500">Owned by {incident.service.ownerTeam}</p>}
          </div>
          <div>
            <p className="mb-1 text-slate-500">Severity</p>
            {canAct ? (
              <select className={inputClass} value={incident.severity} disabled={update.isPending} onChange={(e) => update.mutate({ severity: e.target.value })}>
                {['SEV1', 'SEV2', 'SEV3', 'SEV4'].map((s) => <option key={s}>{s}</option>)}
              </select>
            ) : <SeverityBadge severity={incident.severity} />}
          </div>
          <div>
            <p className="mb-1 text-slate-500">Assignee</p>
            {canAct ? (
              <select
                className={inputClass}
                value={incident.assignee?.id ?? ''}
                disabled={update.isPending}
                onChange={(e) => update.mutate({ assignee: e.target.value || null })}
              >
                <option value="">Unassigned</option>
                {users.data?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            ) : <p>{incident.assignee?.name ?? 'Unassigned'}</p>}
          </div>
          <ErrorMessage error={update.error} />
          <div>
            <p className="text-slate-500">Reported by</p>
            <p>{incident.reportedBy?.name}</p>
            <p className="text-xs text-slate-500">{formatDateTime(incident.createdAt)}</p>
          </div>
          {incident.resolvedAt && (
            <div>
              <p className="text-slate-500">Resolved</p>
              <p>{formatDateTime(incident.resolvedAt)}</p>
              <p className="text-xs text-slate-500">Time to resolve: {formatDuration(resolvedIn)}</p>
            </div>
          )}
          {can('admin') && (
            <div className="border-t border-slate-100 pt-4">
              {/* Two-step delete instead of a browser confirm() dialog. */}
              {confirmDelete ? (
                <div className="flex gap-2">
                  <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>Confirm delete</Button>
                  <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                </div>
              ) : (
                <Button variant="ghost" className="!text-red-600" onClick={() => setConfirmDelete(true)}>Delete incident</Button>
              )}
              <ErrorMessage error={remove.error} />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

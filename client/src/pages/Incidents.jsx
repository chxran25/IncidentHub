import { Link, useSearchParams } from 'react-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, Card, EmptyState, ErrorMessage, PageLoader, SeverityBadge, StatusBadge, inputClass } from '../components/ui.jsx';
import { STATUS_LABELS, timeAgo } from '../lib/format.js';

const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];
const SORTS = {
  '-createdAt': 'Newest first',
  createdAt: 'Oldest first',
  severity: 'Most severe first',
  '-severity': 'Least severe first',
};

export function Incidents() {
  const { can } = useAuth();
  // Filters live in the URL (?status=open&page=2), so a filtered view can be
  // bookmarked or shared, and the back button works as expected.
  const [params, setParams] = useSearchParams();
  const filters = {
    status: params.get('status') ?? '',
    severity: params.get('severity') ?? '',
    service: params.get('service') ?? '',
    sort: params.get('sort') ?? '-createdAt',
    page: Number(params.get('page') ?? 1),
    limit: 15,
  };

  const services = useQuery({ queryKey: ['services'], queryFn: api.services.list });
  const incidents = useQuery({
    queryKey: ['incidents', filters], // new filters → new cache entry → refetch
    queryFn: () => api.incidents.list(filters),
    placeholderData: keepPreviousData, // keep showing the old page while the next loads
  });

  const setFilter = (key) => (e) => {
    const next = new URLSearchParams(params);
    if (e.target.value) next.set(key, e.target.value);
    else next.delete(key);
    next.delete('page'); // new filter → back to page 1
    setParams(next);
  };

  const goToPage = (page) => {
    const next = new URLSearchParams(params);
    next.set('page', page);
    setParams(next);
  };

  const data = incidents.data;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Incidents</h1>
        {can('responder') && (
          <Link to="/incidents/new"><Button>Report incident</Button></Link>
        )}
      </div>

      <Card className="grid grid-cols-2 gap-3 !p-4 md:grid-cols-4">
        <select aria-label="Status" className={inputClass} value={filters.status} onChange={setFilter('status')}>
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Severity" className={inputClass} value={filters.severity} onChange={setFilter('severity')}>
          <option value="">All severities</option>
          {SEVERITIES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Service" className={inputClass} value={filters.service} onChange={setFilter('service')}>
          <option value="">All services</option>
          {services.data?.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="Sort" className={inputClass} value={filters.sort} onChange={setFilter('sort')}>
          {Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Card>

      {incidents.isPending ? (
        <PageLoader />
      ) : incidents.error ? (
        <ErrorMessage error={incidents.error} />
      ) : data.items.length === 0 ? (
        <Card><EmptyState>No incidents match these filters.</EmptyState></Card>
      ) : (
        <Card className="overflow-hidden !p-0">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Severity</th>
                <th className="px-4 py-2.5">Title</th>
                <th className="px-4 py-2.5">Service</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Assignee</th>
                <th className="px-4 py-2.5">Reported</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-slate-100 ${incidents.isPlaceholderData ? 'opacity-60' : ''}`}>
              {data.items.map((i) => (
                <tr key={i.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3"><SeverityBadge severity={i.severity} /></td>
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/incidents/${i.id}`} className="hover:underline">{i.title}</Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{i.service?.name ?? '(deleted)'}</td>
                  <td className="px-4 py-3"><StatusBadge status={i.status} /></td>
                  <td className="px-4 py-3 text-slate-600">{i.assignee?.name ?? <span className="text-slate-400">Unassigned</span>}</td>
                  <td className="px-4 py-3 text-slate-500">{timeAgo(i.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-sm text-slate-600">
            <span>{data.total} incident{data.total === 1 ? '' : 's'} · page {data.page} of {Math.max(1, data.totalPages)}</span>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={data.page <= 1} onClick={() => goToPage(data.page - 1)}>Previous</Button>
              <Button variant="secondary" disabled={data.page >= data.totalPages} onClick={() => goToPage(data.page + 1)}>Next</Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

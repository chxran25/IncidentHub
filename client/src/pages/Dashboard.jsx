import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { Card, ErrorMessage, PageLoader, SeverityBadge, StatusBadge, EmptyState } from '../components/ui.jsx';
import { formatDuration, timeAgo, STATUS_LABELS } from '../lib/format.js';

function StatCard({ label, value, hint, accent = 'text-slate-900' }) {
  return (
    <Card>
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-semibold ${accent}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  );
}

// Horizontal bar list: each bar's width is relative to the largest value.
function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-3 text-sm">
          <span className="w-32 shrink-0">{r.label}</span>
          <span className="h-2.5 flex-1 rounded-full bg-slate-100">
            <span className={`block h-full rounded-full ${r.color ?? 'bg-slate-700'}`} style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="w-8 text-right font-medium tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

const SEV_COLORS = { SEV1: 'bg-red-600', SEV2: 'bg-orange-500', SEV3: 'bg-amber-300', SEV4: 'bg-slate-400' };

export function Dashboard() {
  const stats = useQuery({ queryKey: ['stats'], queryFn: api.stats.summary });
  const recent = useQuery({
    queryKey: ['incidents', { limit: 5 }],
    queryFn: () => api.incidents.list({ limit: 5 }),
  });

  if (stats.isPending) return <PageLoader />;
  if (stats.error) return <ErrorMessage error={stats.error} />;
  const s = stats.data;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Open incidents" value={s.openIncidents} hint={`${s.totalIncidents} total`} />
        <StatCard
          label="Open SEV1"
          value={s.openBySeverity.SEV1}
          accent={s.openBySeverity.SEV1 ? 'text-red-600' : 'text-slate-900'}
          hint="Most critical"
        />
        <StatCard label="MTTR" value={formatDuration(s.mttrMinutes)} hint={`Mean time to resolve, ${s.resolvedCount} resolved`} />
        <StatCard label="Reported in last 7 days" value={s.createdLast7Days} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <h2 className="mb-4 font-semibold">Open by severity</h2>
          <Bars rows={Object.entries(s.openBySeverity).map(([k, v]) => ({ key: k, label: <SeverityBadge severity={k} />, value: v, color: SEV_COLORS[k] }))} />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">All incidents by status</h2>
          <Bars rows={Object.entries(s.byStatus).map(([k, v]) => ({ key: k, label: STATUS_LABELS[k], value: v }))} />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Most affected services</h2>
          {s.topServices.length ? (
            <Bars rows={s.topServices.map((t) => ({ key: t.serviceId, label: <span className="font-mono text-xs">{t.name}</span>, value: t.count }))} />
          ) : (
            <EmptyState>No incidents yet.</EmptyState>
          )}
        </Card>
      </div>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Latest incidents</h2>
          <Link to="/incidents" className="text-sm text-slate-600 hover:text-slate-900">View all →</Link>
        </div>
        {recent.data?.items.length ? (
          <ul className="divide-y divide-slate-100">
            {recent.data.items.map((i) => (
              <li key={i.id}>
                <Link to={`/incidents/${i.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                  <SeverityBadge severity={i.severity} />
                  <span className="flex-1 truncate text-sm font-medium">{i.title}</span>
                  <StatusBadge status={i.status} />
                  <span className="w-28 text-right text-xs text-slate-500">{timeAgo(i.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>No incidents reported yet.</EmptyState>
        )}
      </Card>
    </div>
  );
}

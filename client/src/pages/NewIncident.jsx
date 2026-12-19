import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { Button, Card, ErrorMessage, Field, inputClass, fieldErrors } from '../components/ui.jsx';

export function NewIncident() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ title: '', description: '', severity: 'SEV3', service: '', assignee: '' });

  const services = useQuery({ queryKey: ['services'], queryFn: api.services.list });
  const users = useQuery({ queryKey: ['assignable'], queryFn: api.users.assignable });

  const create = useMutation({
    mutationFn: (body) => api.incidents.create(body),
    onSuccess: ({ incident }) => {
      // Lists and stats are now out of date: mark them stale so they refetch.
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      navigate(`/incidents/${incident.id}`);
    },
  });

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const errors = fieldErrors(create.error);

  const handleSubmit = (e) => {
    e.preventDefault();
    create.mutate({ ...form, assignee: form.assignee || undefined });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Report an incident</h1>
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Title" error={errors.title}>
            <input className={inputClass} value={form.title} onChange={set('title')} placeholder="Checkout returns 500 for card payments" />
          </Field>
          <Field label="Description" error={errors.description}>
            <textarea className={inputClass} rows={4} value={form.description} onChange={set('description')} placeholder="What is happening, who is affected, since when?" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Severity" error={errors.severity}>
              <select className={inputClass} value={form.severity} onChange={set('severity')}>
                <option value="SEV1">SEV1: critical</option>
                <option value="SEV2">SEV2: major</option>
                <option value="SEV3">SEV3: minor</option>
                <option value="SEV4">SEV4: low</option>
              </select>
            </Field>
            <Field label="Service" error={errors.service}>
              <select className={inputClass} value={form.service} onChange={set('service')}>
                <option value="">Choose…</option>
                {services.data?.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Assignee" error={errors.assignee}>
              <select className={inputClass} value={form.assignee} onChange={set('assignee')}>
                <option value="">Unassigned</option>
                {users.data?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </Field>
          </div>
          {create.error && !Object.keys(errors).length && <ErrorMessage error={create.error} />}
          <div className="flex justify-end gap-2">
            <Link to="/incidents"><Button type="button" variant="ghost">Cancel</Button></Link>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Reporting…' : 'Report incident'}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

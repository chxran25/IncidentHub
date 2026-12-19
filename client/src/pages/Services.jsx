import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, Card, EmptyState, ErrorMessage, Field, PageLoader, inputClass, fieldErrors } from '../components/ui.jsx';

const EMPTY = { name: '', ownerTeam: '', description: '' };

function ServiceRow({ service, isAdmin }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.services.remove(service.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['services'] }),
  });

  return (
    <tr className="align-top">
      <td className="px-4 py-3 font-mono text-sm">{service.name}</td>
      <td className="px-4 py-3 text-sm text-slate-600">{service.ownerTeam || '–'}</td>
      <td className="px-4 py-3 text-sm text-slate-600">
        {service.description || '–'}
        {/* e.g. 409 "Service has 2 unresolved incident(s)" */}
        {remove.error && <div className="mt-2"><ErrorMessage error={remove.error} /></div>}
      </td>
      {isAdmin && (
        <td className="whitespace-nowrap px-4 py-3 text-right">
          {confirming ? (
            <>
              <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>Confirm</Button>
              <Button variant="ghost" onClick={() => { setConfirming(false); remove.reset(); }}>Cancel</Button>
            </>
          ) : (
            <Button variant="ghost" className="!text-red-600" onClick={() => setConfirming(true)}>Delete</Button>
          )}
        </td>
      )}
    </tr>
  );
}

export function Services() {
  const { can } = useAuth();
  const isAdmin = can('admin');
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);

  const services = useQuery({ queryKey: ['services'], queryFn: api.services.list });
  const create = useMutation({
    mutationFn: (body) => api.services.create(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      setForm(EMPTY);
    },
  });

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const errors = fieldErrors(create.error);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Services</h1>
      <p className="text-sm text-slate-600">The systems incidents can be reported against.{!isAdmin && ' Only admins can add or remove services.'}</p>

      {isAdmin && (
        <Card>
          <h2 className="mb-3 font-semibold">Add a service</h2>
          <form
            className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end"
            onSubmit={(e) => { e.preventDefault(); create.mutate(form); }}
            noValidate
          >
            <Field label="Name" error={errors.name}>
              <input className={`${inputClass} font-mono`} placeholder="payments-api" value={form.name} onChange={set('name')} />
            </Field>
            <Field label="Owner team" error={errors.ownerTeam}>
              <input className={inputClass} placeholder="Platform" value={form.ownerTeam} onChange={set('ownerTeam')} />
            </Field>
            <Field label="Description" error={errors.description}>
              <input className={inputClass} placeholder="Handles card payments" value={form.description} onChange={set('description')} />
            </Field>
            <Button type="submit" disabled={create.isPending}>Add</Button>
          </form>
          {create.error && !Object.keys(errors).length && <div className="mt-3"><ErrorMessage error={create.error} /></div>}
        </Card>
      )}

      {services.isPending ? (
        <PageLoader />
      ) : services.error ? (
        <ErrorMessage error={services.error} />
      ) : services.data.services.length === 0 ? (
        <Card><EmptyState>No services yet.{isAdmin && ' Add the first one above.'}</EmptyState></Card>
      ) : (
        <Card className="overflow-hidden !p-0">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Owner team</th>
                <th className="px-4 py-2.5">Description</th>
                {isAdmin && <th className="px-4 py-2.5" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.data.services.map((s) => <ServiceRow key={s.id} service={s} isAdmin={isAdmin} />)}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { api, loginAs, createService } from './helpers.js';
import { Incident } from '../src/models/Incident.js';
import { updateIncident } from '../src/services/incident.service.js';

let responder, viewer, admin, service;

beforeEach(async () => {
  responder = await loginAs('responder');
  viewer = await loginAs('viewer');
  admin = await loginAs('admin');
  service = await createService('payments-api');
});

const createIncident = (overrides = {}) =>
  api()
    .post('/api/incidents')
    .set('Cookie', responder.cookie)
    .send({ title: 'Checkout failing', severity: 'SEV2', service: service.id, ...overrides });

const changeStatus = (id, status, cookie = responder.cookie) =>
  api().post(`/api/incidents/${id}/status`).set('Cookie', cookie).send({ status });

describe('creating incidents', () => {
  it('creates an open incident reported by the logged-in user', async () => {
    const res = await createIncident().expect(201);
    const { incident } = res.body;

    expect(incident.status).toBe('open');
    expect(incident.reportedBy.name).toBe(responder.user.name);
    expect(incident.service.name).toBe('payments-api');
    expect(incident.allowedNext).toEqual(['investigating']);
    expect(incident.timeline).toHaveLength(1);
    expect(incident.timeline[0].type).toBe('created');
  });

  it('ignores reportedBy in the body', async () => {
    const res = await createIncident({ reportedBy: admin.user.id }).expect(201);
    expect(res.body.incident.reportedBy.name).toBe(responder.user.name);
  });

  it('rejects viewers with 403', async () => {
    await api()
      .post('/api/incidents')
      .set('Cookie', viewer.cookie)
      .send({ title: 'x', severity: 'SEV2', service: service.id })
      .expect(403);
  });

  it('rejects a bad severity and an unknown service with 400', async () => {
    await createIncident({ severity: 'SEV9' }).expect(400);
    const res = await createIncident({ service: '000000000000000000000000' }).expect(400);
    expect(res.body.error.message).toBe('Service does not exist');
  });
});

describe('status workflow', () => {
  it('follows the workflow, sets resolvedAt on resolve and clears it on reopen', async () => {
    const { id } = (await createIncident()).body.incident;

    await changeStatus(id, 'investigating').expect(200);
    const resolved = await changeStatus(id, 'resolved').expect(200);
    expect(resolved.body.incident.resolvedAt).toBeTruthy();

    const reopened = await changeStatus(id, 'investigating').expect(200);
    expect(reopened.body.incident.resolvedAt).toBeNull();

    const types = reopened.body.incident.timeline.map((e) => e.type);
    expect(types).toEqual(['created', 'status_change', 'status_change', 'status_change']);
  });

  it('returns 409 with the allowed moves when a step is skipped', async () => {
    const { id } = (await createIncident()).body.incident;
    const res = await changeStatus(id, 'resolved').expect(409);
    expect(res.body.error.details).toEqual({ from: 'open', to: 'resolved', allowed: ['investigating'] });
  });

  it('cannot be bypassed through PATCH', async () => {
    const { id } = (await createIncident()).body.incident;
    await api()
      .patch(`/api/incidents/${id}`)
      .set('Cookie', responder.cookie)
      .send({ status: 'resolved' })
      .expect(400);
  });

  it('lets only one of two simultaneous identical changes win', async () => {
    const { id } = (await createIncident()).body.incident;
    const results = await Promise.all([changeStatus(id, 'investigating'), changeStatus(id, 'investigating')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});

describe('editing, notes and deleting', () => {
  it('logs a severity change in the timeline', async () => {
    const { id } = (await createIncident()).body.incident;
    const res = await api()
      .patch(`/api/incidents/${id}`)
      .set('Cookie', responder.cookie)
      .send({ severity: 'SEV1' })
      .expect(200);
    expect(res.body.incident.timeline.at(-1).message).toBe('severity: SEV2 → SEV1');
  });

  it('returns 409 and keeps the other edit when the incident changed since it was read', async () => {
    const { id } = (await createIncident()).body.incident;

    // Interleave deterministically: after the service has read the incident,
    // a competing edit lands before the service writes.
    const realFindById = Incident.findById.bind(Incident);
    const spy = vi.spyOn(Incident, 'findById').mockImplementationOnce((...args) =>
      realFindById(...args).then(async (doc) => {
        await updateIncident(id, { severity: 'SEV1' }, responder.user);
        return doc;
      }),
    );

    await expect(updateIncident(id, { title: 'Late edit' }, responder.user)).rejects.toMatchObject({
      status: 409,
    });
    spy.mockRestore();

    const stored = await Incident.findById(id);
    expect(stored.severity).toBe('SEV1'); // the first edit survived
    expect(stored.title).toBe('Checkout failing'); // the stale edit was not applied
    expect(stored.timeline.filter((e) => e.type === 'update')).toHaveLength(1);
  });

  it('returns 404 when the incident is deleted before the update is written', async () => {
    const { id } = (await createIncident()).body.incident;
    const realFindById = Incident.findById.bind(Incident);
    const spy = vi.spyOn(Incident, 'findById').mockImplementationOnce((...args) =>
      realFindById(...args).then(async (doc) => {
        await Incident.deleteOne({ _id: id });
        return doc;
      }),
    );
    await expect(updateIncident(id, { title: 'x' }, responder.user)).rejects.toMatchObject({ status: 404 });
    spy.mockRestore();
  });

  it('still applies sequential edits, each logged once', async () => {
    const { id } = (await createIncident()).body.incident;
    await api().patch(`/api/incidents/${id}`).set('Cookie', responder.cookie).send({ title: 'A' }).expect(200);
    const res = await api()
      .patch(`/api/incidents/${id}`)
      .set('Cookie', responder.cookie)
      .send({ title: 'B', severity: 'SEV1' })
      .expect(200);
    expect(res.body.incident.title).toBe('B');
    expect(res.body.incident.timeline.filter((e) => e.type === 'update')).toHaveLength(2);
  });

  it('adds a note', async () => {
    const { id } = (await createIncident()).body.incident;
    const res = await api()
      .post(`/api/incidents/${id}/notes`)
      .set('Cookie', responder.cookie)
      .send({ message: 'Rolled back' })
      .expect(201);
    expect(res.body.incident.timeline.at(-1)).toMatchObject({ type: 'note', message: 'Rolled back' });
  });

  it('only lets admins delete', async () => {
    const { id } = (await createIncident()).body.incident;
    await api().delete(`/api/incidents/${id}`).set('Cookie', responder.cookie).expect(403);
    await api().delete(`/api/incidents/${id}`).set('Cookie', admin.cookie).expect(204);
    await api().get(`/api/incidents/${id}`).set('Cookie', admin.cookie).expect(404);
  });

  it('returns 400 for a malformed id', async () => {
    await api().get('/api/incidents/not-an-id').set('Cookie', viewer.cookie).expect(400);
  });
});

describe('listing', () => {
  it('filters, paginates and leaves out the timeline', async () => {
    await createIncident({ severity: 'SEV1' });
    await createIncident({ severity: 'SEV1' });
    await createIncident({ severity: 'SEV3' });

    const res = await api()
      .get('/api/incidents?severity=SEV1&limit=1&page=2')
      .set('Cookie', viewer.cookie)
      .expect(200);

    expect(res.body).toMatchObject({ total: 2, page: 2, limit: 1, totalPages: 2 });
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].timeline).toBeUndefined();
  });

  it('pages stably when many incidents share the same sort key', async () => {
    for (let i = 0; i < 7; i++) await createIncident({ severity: 'SEV2', title: `inc ${i}` });

    for (const sort of ['severity', '-severity', 'createdAt', '-createdAt']) {
      const seen = [];
      for (let page = 1; page <= 4; page++) {
        const res = await api()
          .get(`/api/incidents?sort=${sort}&limit=2&page=${page}`)
          .set('Cookie', viewer.cookie)
          .expect(200);
        seen.push(...res.body.items.map((i) => i.id));
      }
      expect(seen).toHaveLength(7);
      expect(new Set(seen).size).toBe(7); // no repeats, nothing skipped
    }
  });

  it('orders ties by _id, in the direction of the primary sort', async () => {
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push((await createIncident({ severity: 'SEV2' })).body.incident.id);

    const asc = await api().get('/api/incidents?sort=severity').set('Cookie', viewer.cookie).expect(200);
    expect(asc.body.items.map((i) => i.id)).toEqual(ids);
    const desc = await api().get('/api/incidents?sort=-severity').set('Cookie', viewer.cookie).expect(200);
    expect(desc.body.items.map((i) => i.id)).toEqual([...ids].reverse());
  });

  it('rejects invalid query params with 400', async () => {
    await api().get('/api/incidents?status=bogus').set('Cookie', viewer.cookie).expect(400);
    await api().get('/api/incidents?limit=1000').set('Cookie', viewer.cookie).expect(400);
  });

  it('requires login', async () => {
    await api().get('/api/incidents').expect(401);
  });
});

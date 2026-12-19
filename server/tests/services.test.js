import { describe, it, expect, beforeEach } from 'vitest';
import { api, loginAs, createService } from './helpers.js';
import { Incident } from '../src/models/Incident.js';

let admin, responder;

beforeEach(async () => {
  admin = await loginAs('admin');
  responder = await loginAs('responder');
});

describe('services API', () => {
  it('lets any logged-in user list services, sorted by name', async () => {
    await createService('zeta-api');
    await createService('alpha-api');
    const res = await api().get('/api/services').set('Cookie', responder.cookie).expect(200);
    expect(res.body.services.map((s) => s.name)).toEqual(['alpha-api', 'zeta-api']);
  });

  it('lets admins create, update and delete', async () => {
    const created = await api()
      .post('/api/services')
      .set('Cookie', admin.cookie)
      .send({ name: 'Auth-Service', ownerTeam: 'Identity' })
      .expect(201);
    expect(created.body.service.name).toBe('auth-service'); // lower-cased

    const { id } = created.body.service;
    const updated = await api()
      .patch(`/api/services/${id}`)
      .set('Cookie', admin.cookie)
      .send({ ownerTeam: 'Platform' })
      .expect(200);
    expect(updated.body.service.ownerTeam).toBe('Platform');

    await api().delete(`/api/services/${id}`).set('Cookie', admin.cookie).expect(204);
  });

  it('forbids non-admins from changing services', async () => {
    const service = await createService();
    await api().post('/api/services').set('Cookie', responder.cookie).send({ name: 'x-api' }).expect(403);
    await api().patch(`/api/services/${service.id}`).set('Cookie', responder.cookie).send({ ownerTeam: 'x' }).expect(403);
    await api().delete(`/api/services/${service.id}`).set('Cookie', responder.cookie).expect(403);
  });

  it('rejects a duplicate name with 409 and a bad name with 400', async () => {
    await createService('payments-api');
    await api().post('/api/services').set('Cookie', admin.cookie).send({ name: 'payments-api' }).expect(409);
    await api().post('/api/services').set('Cookie', admin.cookie).send({ name: 'Bad Name!' }).expect(400);
  });

  it('refuses to delete a service with unresolved incidents (409), allows it once resolved', async () => {
    const service = await createService();
    const incident = await Incident.create({
      title: 'Down',
      severity: 'SEV1',
      service: service._id,
      reportedBy: admin.user._id,
    });

    const res = await api().delete(`/api/services/${service.id}`).set('Cookie', admin.cookie).expect(409);
    expect(res.body.error.details.openIncidents).toBe(1);

    await Incident.updateOne({ _id: incident._id }, { status: 'resolved', resolvedAt: new Date() });
    await api().delete(`/api/services/${service.id}`).set('Cookie', admin.cookie).expect(204);
  });

  it('returns 404 for a service that does not exist', async () => {
    await api()
      .patch('/api/services/000000000000000000000000')
      .set('Cookie', admin.cookie)
      .send({ ownerTeam: 'x' })
      .expect(404);
  });
});

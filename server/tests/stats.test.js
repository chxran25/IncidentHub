import { describe, it, expect } from 'vitest';
import { api, loginAs, createService } from './helpers.js';
import { Incident } from '../src/models/Incident.js';

const HOUR = 60 * 60 * 1000;

describe('GET /api/stats/summary', () => {
  it('returns zeros (and null MTTR) with no incidents', async () => {
    const { cookie } = await loginAs('viewer');
    const res = await api().get('/api/stats/summary').set('Cookie', cookie).expect(200);
    expect(res.body).toMatchObject({
      totalIncidents: 0,
      openIncidents: 0,
      openBySeverity: { SEV1: 0, SEV2: 0, SEV3: 0, SEV4: 0 },
      mttrMinutes: null,
      topServices: [],
    });
  });

  it('counts open incidents by severity, computes MTTR and ranks services', async () => {
    const { user, cookie } = await loginAs('responder');
    const payments = await createService('payments-api');
    const auth = await createService('auth-service');
    const base = { reportedBy: user._id, title: 't' };
    const now = Date.now();

    // Insert directly so we control createdAt/resolvedAt exactly.
    // (timestamps: false stops Mongoose from overwriting createdAt.)
    await Incident.insertMany(
      [
        { ...base, service: payments._id, severity: 'SEV1', status: 'open' },
        { ...base, service: payments._id, severity: 'SEV1', status: 'investigating' },
        { ...base, service: payments._id, severity: 'SEV3', status: 'resolved',
          createdAt: new Date(now - 2 * HOUR), resolvedAt: new Date(now) }, // 120 min
        { ...base, service: auth._id, severity: 'SEV2', status: 'resolved',
          createdAt: new Date(now - 1 * HOUR), resolvedAt: new Date(now) }, //  60 min
      ],
      { timestamps: false },
    );

    const res = await api().get('/api/stats/summary').set('Cookie', cookie).expect(200);

    expect(res.body.totalIncidents).toBe(4);
    expect(res.body.openIncidents).toBe(2);
    expect(res.body.openBySeverity).toEqual({ SEV1: 2, SEV2: 0, SEV3: 0, SEV4: 0 });
    expect(res.body.byStatus).toMatchObject({ open: 1, investigating: 1, resolved: 2 });
    expect(res.body.mttrMinutes).toBe(90); // (120 + 60) / 2
    expect(res.body.resolvedCount).toBe(2);
    expect(res.body.topServices[0]).toMatchObject({ name: 'payments-api', count: 3 });
    expect(res.body.topServices[1]).toMatchObject({ name: 'auth-service', count: 1 });
  });

  it('requires login', async () => {
    await api().get('/api/stats/summary').expect(401);
  });
});

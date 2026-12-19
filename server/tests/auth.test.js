import { describe, it, expect } from 'vitest';
import { api, loginAs } from './helpers.js';
import { User } from '../src/models/User.js';

const newUser = { name: 'Asha', email: 'asha@test.local', password: 'password123' };

describe('POST /api/auth/register', () => {
  it('creates a responder, sets an httpOnly cookie and never returns the password', async () => {
    const res = await api().post('/api/auth/register').send(newUser).expect(201);

    expect(res.body.user).toMatchObject({ name: 'Asha', email: 'asha@test.local', role: 'responder' });
    expect(res.body.user.password).toBeUndefined();
    expect(res.headers['set-cookie'][0]).toMatch(/^token=.+HttpOnly/);
  });

  it('ignores a role in the body, so nobody can self-register as admin', async () => {
    const res = await api().post('/api/auth/register').send({ ...newUser, role: 'admin' }).expect(201);
    expect(res.body.user.role).toBe('responder');
  });

  it('stores a bcrypt hash, not the plain password', async () => {
    await api().post('/api/auth/register').send(newUser).expect(201);
    const stored = await User.findOne({ email: newUser.email }).select('+password');
    expect(stored.password).not.toBe(newUser.password);
    expect(stored.password).toMatch(/^\$2[aby]\$/);
  });

  it('returns 409 for a duplicate email (case-insensitive)', async () => {
    await api().post('/api/auth/register').send(newUser).expect(201);
    const res = await api()
      .post('/api/auth/register')
      .send({ ...newUser, email: 'ASHA@test.local' })
      .expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('returns 400 with per-field details for invalid input', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: 'short' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.path).sort()).toEqual(['email', 'name', 'password']);
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with the right password', async () => {
    await api().post('/api/auth/register').send(newUser);
    const res = await api()
      .post('/api/auth/login')
      .send({ email: newUser.email, password: newUser.password })
      .expect(200);
    expect(res.headers['set-cookie'][0]).toMatch(/^token=/);
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    await api().post('/api/auth/register').send(newUser);
    const wrongPassword = await api()
      .post('/api/auth/login')
      .send({ email: newUser.email, password: 'wrong-password' })
      .expect(401);
    const unknownEmail = await api()
      .post('/api/auth/login')
      .send({ email: 'nobody@test.local', password: 'whatever123' })
      .expect(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });
});

describe('GET /api/auth/me and logout', () => {
  it('returns the current user with a valid cookie', async () => {
    const { cookie } = await loginAs('viewer');
    const res = await api().get('/api/auth/me').set('Cookie', cookie).expect(200);
    expect(res.body.user.role).toBe('viewer');
  });

  it('returns 401 without a cookie or with a tampered token', async () => {
    const { cookie } = await loginAs();
    await api().get('/api/auth/me').expect(401);
    await api().get('/api/auth/me').set('Cookie', cookie.slice(0, -4) + 'abcd').expect(401);
  });

  it('returns 401 if the user was deleted after logging in', async () => {
    const { user, cookie } = await loginAs();
    await User.deleteOne({ _id: user._id });
    await api().get('/api/auth/me').set('Cookie', cookie).expect(401);
  });

  it('clears the cookie on logout', async () => {
    const { cookie } = await loginAs();
    const res = await api().post('/api/auth/logout').set('Cookie', cookie).expect(204);
    expect(res.headers['set-cookie'][0]).toMatch(/^token=;/);
  });

  it('still logs out (and clears the cookie) when the token is invalid', async () => {
    const res = await api().post('/api/auth/logout').set('Cookie', 'token=garbage').expect(204);
    expect(res.headers['set-cookie'][0]).toMatch(/^token=;/);
  });
});

import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Service } from '../src/models/Service.js';
import { signToken } from '../src/services/auth.service.js';

export const api = () => request(app);

let counter = 0;

// Creates a user with the given role straight in the DB and returns the
// cookie header to act as them. Faster than going through /register each time.
export async function loginAs(role = 'responder') {
  counter += 1;
  const user = await User.create({
    name: `${role} ${counter}`,
    email: `${role}${counter}@test.local`,
    password: 'password123',
    role,
  });
  return { user, cookie: `token=${signToken(user)}` };
}

export function createService(name = `svc-${++counter}`) {
  return Service.create({ name, ownerTeam: 'Platform' });
}

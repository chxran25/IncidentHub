import { beforeAll, afterEach, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongod;

// A real, throwaway MongoDB per test file: real queries, indexes and
// aggregations, but nothing touches Atlas and every run starts clean.
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  // Build indexes up front so unique constraints (email, service name) are enforced.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
});

// Wipe data between tests so no test depends on another's leftovers.
// deleteMany (not drop) keeps the indexes.
afterEach(async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

import mongoose from 'mongoose';

export async function connectDB(uri) {
  // Log connection changes so a dropped Atlas connection is visible in the logs.
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));

  // Give up after 10s instead of hanging forever if Atlas is unreachable
  // (wrong IP allow-list, paused cluster, bad credentials...).
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  console.log(`MongoDB connected (db: ${mongoose.connection.name})`);
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

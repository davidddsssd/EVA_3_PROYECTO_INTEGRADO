import { Pool } from 'pg';
import mongoose from 'mongoose';
import { config } from './config';

export const pool = new Pool({ connectionString: config.DATABASE_URL });

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error', error);
});

export async function connectMongo(): Promise<void> {
  await mongoose.connect(config.MONGODB_URI);
}

export async function closeDatabases(): Promise<void> {
  await Promise.all([pool.end(), mongoose.disconnect()]);
}

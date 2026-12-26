import path from 'node:path';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import * as schema from './schema';
import { seedIfEmpty } from './seed';

// Production: Neon (DATABASE_URL, set by the Vercel integration). Local and CI: PGlite, an in-process Postgres.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<any, typeof schema>;

type Holder = { db?: Db; ready?: Promise<Db> };
const g = globalThis as unknown as { __tendDb?: Holder };
const holder: Holder = (g.__tendDb ??= {});

export const MIGRATIONS = path.join(process.cwd(), 'drizzle');

async function open(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { neon } = await import('@neondatabase/serverless');
    const { drizzle } = await import('drizzle-orm/neon-http');
    // Migrations and seeding run at build time for Neon (scripts/db-setup.ts).
    return drizzle(neon(process.env.DATABASE_URL), { schema }) as unknown as Db;
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const client = new PGlite(process.env.PGLITE_DIR || undefined);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  await seedIfEmpty(db as unknown as Db);
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  if (!holder.ready) holder.ready = open().then((db) => (holder.db = db));
  return holder.ready;
}

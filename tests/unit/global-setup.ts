import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestProject } from 'vitest/node';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '../../src/db/schema';
import { seed } from '../../src/db/seed';
import type { Db } from '../../src/db/client';

// Migrating and seeding a new PGlite takes about 2 s; loading a copy of one takes about 0.2 s.
// So the seeded story is built once per test run, saved as a data directory, and every test
// that needs a database loads its own copy of it (`freshDb` in ./fresh-db.ts).
export default async function setup(project: TestProject) {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  await seed(db as unknown as Db);
  const dump = await client.dumpDataDir('none');
  await client.close();
  const dir = mkdtempSync(path.join(os.tmpdir(), 'tend-unit-db-'));
  const file = path.join(dir, 'seeded.tar');
  writeFileSync(file, Buffer.from(await dump.arrayBuffer()));
  project.provide('seededDb', file);
  return () => rmSync(dir, { recursive: true, force: true });
}

declare module 'vitest' {
  export interface ProvidedContext {
    seededDb: string;
  }
}

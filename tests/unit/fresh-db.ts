import { readFile } from 'node:fs/promises';
import { inject } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '@/db/schema';
import type { Db } from '@/db/client';

let saved: Promise<Blob> | undefined;

/** A new database holding the seeded demo story, as on a fresh Reset. Each call is its own copy. */
export async function freshDb(): Promise<Db> {
  saved ??= readFile(inject('seededDb')).then((buf) => new Blob([buf]));
  const client = new PGlite({ loadDataDir: await saved });
  return drizzle(client, { schema }) as unknown as Db;
}

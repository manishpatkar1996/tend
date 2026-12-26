// Runs before `next build`. With DATABASE_URL (Neon on Vercel): apply migrations and seed if empty.
// Without it (local, CI): nothing to do; the app uses PGlite and sets itself up on first request.
import path from 'node:path';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.log('db-setup: no DATABASE_URL, skipping (PGlite at runtime)'); return; }
  const { neon } = await import('@neondatabase/serverless');
  const { drizzle } = await import('drizzle-orm/neon-http');
  const { migrate } = await import('drizzle-orm/neon-http/migrator');
  const schema = await import('../src/db/schema');
  const { seedIfEmpty, seedOutdated, resetDemo } = await import('../src/db/seed');
  const db = drizzle(neon(url), { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), 'drizzle') });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const seeded = await seedIfEmpty(db as any);
  // An older demo story (before the golden invoices that skill changes are replayed against) is reloaded once.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reloaded = !seeded && (await seedOutdated(db as any)) ? (await resetDemo(db as any), true) : false;
  console.log('db-setup: migrations applied' + (seeded ? ', demo data seeded' : reloaded ? ', demo story reloaded (outdated seed)' : ', data already present'));
}
main().catch((e) => { console.error(e); process.exit(1); });

import { openDatabase } from './client';
import type { DatabaseClient } from './client';
import { migrate } from './migrations';

let database: Promise<DatabaseClient> | null = null;

/** Opens and migrates the app database once; every screen shares the same connection. */
export function getDatabase(): Promise<DatabaseClient> {
  database ??= (async () => {
    const db = await openDatabase();
    await migrate(db);
    return db;
  })();
  database.catch(() => {
    database = null; // allow a retry after a failed open
  });
  return database;
}

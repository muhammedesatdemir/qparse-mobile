import * as SQLite from 'expo-sqlite';

export type SqlValue = string | number | null;

/** The slice of the `expo-sqlite` async API that QSlice uses. Tests implement it with `node:sqlite`. */
export interface DatabaseClient {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: SqlValue[]): Promise<{ lastInsertRowId: number; changes: number }>;
  getFirstAsync<T>(sql: string, ...params: SqlValue[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...params: SqlValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

/** Opens the on-device database. Call `migrate` before using it. */
export async function openDatabase(name = 'qslice.db'): Promise<DatabaseClient> {
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return db;
}

import type { DatabaseClient } from './client';

/** Known setting keys. */
export type SettingKey =
  | 'locale'
  | 'welcome_seen'
  | 'free_smart_repair_used'
  | 'smart_repair_credits'
  | 'smart_repair_fallback_day';

export async function getSetting(db: DatabaseClient, key: SettingKey): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', key);
  return row ? row.value : null;
}

export async function setSetting(db: DatabaseClient, key: SettingKey, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

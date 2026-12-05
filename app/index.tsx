import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { listDecks, migrate, openDatabase } from '../src/storage';

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; deckCount: number }
  | { kind: 'error'; message: string };

/** Smoke screen: proves SQLite opens, migrates, and can be queried. */
export default function Home() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });

  useEffect(() => {
    (async () => {
      const db = await openDatabase();
      await migrate(db);
      const decks = await listDecks(db);
      setStatus({ kind: 'ready', deckCount: decks.length });
    })().catch((error: unknown) => {
      setStatus({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    });
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>QSlice</Text>
      {status.kind === 'loading' && <Text>Opening database...</Text>}
      {status.kind === 'ready' && <Text>Database ready. Decks: {status.deckCount}</Text>}
      {status.kind === 'error' && <Text>Database error: {status.message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { fontSize: 28, fontWeight: '700' },
});

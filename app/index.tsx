import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../src/components/Badge';
import { Button, IconButton } from '../src/components/Button';
import { BottomBar, Screen } from '../src/components/Screen';
import { importErrorMessage, importPdf } from '../src/pdf/importPdf';
import { usePdfExtractor } from '../src/pdf/PdfBridge';
import { deleteDeck, getDatabase, listAttemptSummaries, listDecks } from '../src/storage';
import type { Deck } from '../src/storage';
import { colors, font, radius, shadow, space } from '../src/theme/tokens';

interface DeckRow {
  deck: Deck;
  attempts: number;
  last: string | null;
}

export default function Library() {
  const router = useRouter();
  const { extract, bridge } = usePdfExtractor();
  const [rows, setRows] = useState<DeckRow[] | null>(null);
  const [importing, setImporting] = useState(false);

  const refresh = useCallback(async () => {
    const db = await getDatabase();
    const decks = await listDecks(db);
    setRows(
      await Promise.all(
        decks.map(async (deck): Promise<DeckRow> => {
          const attempts = await listAttemptSummaries(db, deck.id);
          const last = attempts.find((attempt) => attempt.finishedAt !== null);
          return { deck, attempts: attempts.length, last: last ? `${last.correct}/${last.total}` : null };
        }),
      ),
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh().catch((error: unknown) => Alert.alert('Database error', importErrorMessage(error)));
    }, [refresh]),
  );

  const onImport = async () => {
    setImporting(true);
    try {
      const result = await importPdf(await getDatabase(), extract);
      if (!result) return;
      await refresh();
      Alert.alert(result.title, [`${result.questionCount} questions imported.`, ...result.notes].join('\n\n'));
    } catch (error) {
      Alert.alert('Import failed', importErrorMessage(error));
    } finally {
      setImporting(false);
    }
  };

  const confirmDelete = (deck: Deck) =>
    Alert.alert('Delete deck?', `"${deck.title}" and all its attempts will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          (async () => {
            await deleteDeck(await getDatabase(), deck.id);
            await refresh();
          })().catch((error: unknown) => Alert.alert('Delete failed', importErrorMessage(error)));
        },
      },
    ]);

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>QSlice</Text>
        <Text style={styles.subtitle}>Offline PDF Quiz</Text>
      </View>
      <FlatList
        data={rows ?? []}
        keyExtractor={(row) => String(row.deck.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          rows === null ? undefined : (
            <View style={styles.empty}>
              <Ionicons name="document-text-outline" size={48} color={colors.brand} />
              <Text style={styles.emptyTitle}>No decks yet</Text>
              <Text style={styles.muted}>Import a text-based exam PDF from your device. Everything stays on this phone.</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => router.push(`/deck/${item.deck.id}`)}>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle} numberOfLines={2}>{item.deck.title}</Text>
              <View style={styles.badges}>
                <Badge label={`${item.deck.questionCount} questions`} tone="brand" />
                <Badge label={item.last ? `Last: ${item.last} • ${item.attempts} attempts` : item.attempts > 0 ? `${item.attempts} in progress` : 'Not attempted'} />
              </View>
              <Text style={styles.muted} numberOfLines={1}>{item.deck.sourceName}</Text>
            </View>
            <IconButton name="trash-outline" label={`Delete ${item.deck.title}`} color={colors.wrong} onPress={() => confirmDelete(item.deck)} />
          </Pressable>
        )}
      />
      <BottomBar>
        {importing ? (
          <View style={styles.busy}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.muted}>Reading PDF on this device...</Text>
          </View>
        ) : (
          <Button title="Import PDF" icon="add-circle-outline" onPress={onImport} flex />
        )}
      </BottomBar>
      {bridge}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  title: { fontSize: font.title, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: font.body, color: colors.muted },
  list: { padding: space.lg, gap: space.md, flexGrow: 1 },
  empty: { alignItems: 'center', gap: space.sm, padding: space.xl, marginTop: space.xl, backgroundColor: colors.card, borderRadius: radius.lg, ...shadow },
  emptyTitle: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, textAlign: 'auto' },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, gap: space.sm, ...shadow },
  cardBody: { flex: 1, gap: space.sm },
  cardTitle: { fontSize: font.body + 1, fontWeight: '700', color: colors.text },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  busy: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md },
});

import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { importErrorMessage, importPdf } from '../src/pdf/importPdf';
import { usePdfExtractor } from '../src/pdf/PdfBridge';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteDeck, getDatabase, listDecks } from '../src/storage';
import type { Deck } from '../src/storage';

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { extract, bridge } = usePdfExtractor();
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [importing, setImporting] = useState(false);

  const refresh = useCallback(async () => {
    setDecks(await listDecks(await getDatabase()));
  }, []);

  useEffect(() => {
    refresh().catch((error: unknown) => Alert.alert('Database error', importErrorMessage(error)));
  }, [refresh]);

  const onImport = async () => {
    setImporting(true);
    try {
      const result = await importPdf(await getDatabase(), extract);
      if (!result) return;
      await refresh();
      const summary = `${result.questionCount} questions imported.`;
      Alert.alert(result.title, [summary, ...result.notes].join('\n\n'));
    } catch (error) {
      Alert.alert('Import failed', importErrorMessage(error));
    } finally {
      setImporting(false);
    }
  };

  const onDelete = (deck: Deck) => {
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
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={decks ?? []}
        keyExtractor={(deck) => String(deck.id)}
        contentContainerStyle={[styles.list, { paddingLeft: Math.max(insets.left, 16), paddingRight: Math.max(insets.right, 16) }]}
        ListEmptyComponent={
          decks === null ? undefined : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No decks yet</Text>
              <Text style={styles.muted}>Import a two-column exam PDF from your device to get started.</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <Pressable style={styles.row} onPress={() => router.push(`/deck/${item.id}`)}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.muted}>
                {item.questionCount} questions · {item.sourceName}
              </Text>
            </View>
            <Pressable onPress={() => onDelete(item)} hitSlop={8}>
              <Text style={styles.delete}>Delete</Text>
            </Pressable>
          </Pressable>
        )}
      />
      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 16), paddingLeft: Math.max(insets.left, 16), paddingRight: Math.max(insets.right, 16) },
        ]}
      >
        {importing ? (
          <View style={styles.busy}>
            <ActivityIndicator />
            <Text style={styles.muted}>Reading PDF on this device...</Text>
          </View>
        ) : (
          <Pressable style={styles.button} onPress={onImport}>
            <Text style={styles.buttonText}>Import PDF</Text>
          </Pressable>
        )}
      </View>
      {bridge}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: 16, gap: 10, flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 80 },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  muted: { color: '#666' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#bbb',
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  delete: { color: '#c0392b', fontWeight: '600' },
  footer: { paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#bbb' },
  busy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 14 },
  button: { backgroundColor: '#1f6feb', borderRadius: 10, padding: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});

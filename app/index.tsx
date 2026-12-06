import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionSheet } from '../src/components/ActionSheet';
import type { SheetAction } from '../src/components/ActionSheet';
import { Badge } from '../src/components/Badge';
import { Button, IconButton } from '../src/components/Button';
import { LanguageSwitch } from '../src/components/LanguageSwitch';
import { BottomBar, Screen } from '../src/components/Screen';
import { WelcomeView } from '../src/components/WelcomeView';
import { useI18n } from '../src/i18n/LocaleProvider';
import { importErrorMessage, importPdf } from '../src/pdf/importPdf';
import { usePdfExtractor } from '../src/pdf/PdfBridge';
import { sampleExam } from '../src/sample/sampleExam';
import {
  deleteDeck,
  findOrStartAttempt,
  getDatabase,
  getSetting,
  listAttemptSummaries,
  listDecks,
  saveParsedExam,
  setSetting,
} from '../src/storage';
import type { Deck } from '../src/storage';
import { colors, font, radius, shadow, space } from '../src/theme/tokens';

interface DeckRow {
  deck: Deck;
  attempts: number;
  last: string | null;
  /** Newest unfinished attempt that has at least one answer. */
  progress: { answered: number; total: number } | null;
}

export default function Library() {
  const router = useRouter();
  const { t, locale, plural } = useI18n();
  const { extract, bridge } = usePdfExtractor();
  const [rows, setRows] = useState<DeckRow[] | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuDeck, setMenuDeck] = useState<Deck | null>(null);

  const refresh = useCallback(async () => {
    const db = await getDatabase();
    const decks = await listDecks(db);
    const loaded = await Promise.all(
      decks.map(async (deck): Promise<DeckRow> => {
        const attempts = await listAttemptSummaries(db, deck.id);
        const last = attempts.find((attempt) => attempt.finishedAt !== null);
        const open = attempts.find((attempt) => attempt.finishedAt === null);
        return {
          deck,
          attempts: attempts.length,
          last: last ? `${last.correct}/${last.total}` : null,
          progress: open && open.answered > 0 ? { answered: open.answered, total: open.total } : null,
        };
      }),
    );
    setRows(loaded);
    // Existing users who already have decks never need the welcome view.
    setWelcome(loaded.length === 0 && (await getSetting(db, 'welcome_seen')) === null);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh().catch((error: unknown) => Alert.alert(t('databaseError'), importErrorMessage(error, t)));
    }, [refresh, t]),
  );

  const markWelcomeSeen = async () => {
    await setSetting(await getDatabase(), 'welcome_seen', '1');
    setWelcome(false);
  };

  /** Opens the deck's quiz: continues an unfinished attempt or starts Practice + Focus. */
  const openQuiz = async (deckId: number, options?: { exam?: boolean; imported?: boolean }) => {
    const attemptId = await findOrStartAttempt(await getDatabase(), deckId, options?.exam ? 'exam' : undefined);
    router.push(options?.imported ? `/quiz/${attemptId}?imported=1` : `/quiz/${attemptId}`);
  };

  const guard = async (title: string, action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      Alert.alert(title, importErrorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };

  const onImport = () =>
    guard(t('importFailed'), async () => {
      const result = await importPdf(await getDatabase(), extract);
      if (!result) return;
      await markWelcomeSeen();
      await openQuiz(result.deckId, { imported: true });
    });

  const onSample = () =>
    guard(t('importFailed'), async () => {
      const deckId = await saveParsedExam(await getDatabase(), sampleExam(locale), t('sampleSource'));
      await markWelcomeSeen();
      await openQuiz(deckId);
    });

  const confirmDelete = (deck: Deck) =>
    Alert.alert(t('deleteDeckTitle'), t('deleteDeckBody', { title: deck.title }), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('deleteDeck'),
        style: 'destructive',
        onPress: () => {
          (async () => {
            await deleteDeck(await getDatabase(), deck.id);
            await refresh();
          })().catch((error: unknown) => Alert.alert(t('deleteFailed'), importErrorMessage(error, t)));
        },
      },
    ]);

  const menuActions = (deck: Deck): SheetAction[] => [
    { label: t('startExam'), icon: 'timer-outline', onPress: () => void openQuiz(deck.id, { exam: true }).catch((e: unknown) => Alert.alert(t('unknownError'), importErrorMessage(e, t))) },
    { label: t('historyOptions'), icon: 'time-outline', onPress: () => router.push(`/deck/${deck.id}`) },
    { label: t('editQuestions'), icon: 'create-outline', onPress: () => router.push(`/deck/questions/${deck.id}`) },
    { label: t('deleteDeck'), icon: 'trash-outline', destructive: true, onPress: () => confirmDelete(deck) },
  ];

  const statuses = (row: DeckRow): string[] => {
    const labels: string[] = [];
    if (row.progress) labels.push(t('inProgressCount', row.progress));
    if (row.last) labels.push(`${t('lastScore', { score: row.last })} • ${plural('attempts', row.attempts)}`);
    return labels.length > 0 ? labels : [t('notAttempted')];
  };

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>QSlice</Text>
          <Text style={styles.subtitle}>{t('tagline')}</Text>
        </View>
        <LanguageSwitch />
      </View>
      {welcome ? (
        <WelcomeView busy={busy} onImport={() => void onImport()} onSample={() => void onSample()} onSkip={() => void markWelcomeSeen().catch(() => setWelcome(false))} />
      ) : (
        <>
          <FlatList
            data={rows ?? []}
            keyExtractor={(row) => String(row.deck.id)}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              rows === null ? undefined : (
                <View style={styles.empty}>
                  <Ionicons name="document-text-outline" size={48} color={colors.ink} />
                  <Text style={styles.emptyTitle}>{t('emptyTitle')}</Text>
                  <Text style={styles.emptyBody}>{t('emptyBody')}</Text>
                  <Button title={t('trySample')} variant="secondary" onPress={() => void onSample()} disabled={busy} />
                </View>
              )
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                style={styles.card}
                onPress={() => void openQuiz(item.deck.id).catch((e: unknown) => Alert.alert(t('unknownError'), importErrorMessage(e, t)))}
              >
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle} numberOfLines={2}>{item.deck.title}</Text>
                  <View style={styles.badges}>
                    <Badge label={plural('questions', item.deck.questionCount)} tone="ink" />
                    {statuses(item).map((label) => <Badge key={label} label={label} />)}
                  </View>
                  <Text style={styles.source} numberOfLines={1}>{item.deck.sourceName}</Text>
                </View>
                <IconButton name="ellipsis-horizontal" label={t('moreOptions')} onPress={() => setMenuDeck(item.deck)} />
              </Pressable>
            )}
          />
          <BottomBar>
            {busy ? (
              <View style={styles.busy}>
                <ActivityIndicator color={colors.ink} />
                <Text style={styles.source}>{t('readingPdf')}</Text>
              </View>
            ) : (
              <Button title={t('importPdf')} icon="add-circle-outline" onPress={() => void onImport()} flex />
            )}
          </BottomBar>
        </>
      )}
      <ActionSheet
        visible={menuDeck !== null}
        title={menuDeck?.title}
        actions={menuDeck ? menuActions(menuDeck) : []}
        onClose={() => setMenuDeck(null)}
      />
      {bridge}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  headerText: { flex: 1 },
  title: { fontSize: font.title, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: font.body, color: colors.muted },
  list: { padding: space.lg, gap: space.md, flexGrow: 1 },
  empty: { alignItems: 'stretch', gap: space.md, padding: space.xl, marginTop: space.xl, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, ...shadow },
  emptyTitle: { fontSize: font.heading, fontWeight: '700', color: colors.text, textAlign: 'center' },
  emptyBody: { color: colors.muted, textAlign: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, gap: space.sm, borderWidth: 1, borderColor: colors.border, ...shadow },
  cardBody: { flex: 1, gap: space.sm },
  cardTitle: { fontSize: font.body + 1, fontWeight: '700', color: colors.text },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  source: { color: colors.faint, fontSize: 12 },
  busy: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md },
});

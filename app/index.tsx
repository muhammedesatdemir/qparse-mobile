import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useDialog } from '../src/components/AppDialog';
import { AboutModal } from '../src/components/AboutModal';
import { ActionSheet } from '../src/components/ActionSheet';
import type { SheetAction } from '../src/components/ActionSheet';
import { Badge } from '../src/components/Badge';
import type { BadgeTone } from '../src/components/Badge';
import { Button, IconButton } from '../src/components/Button';
import { CourseFilter } from '../src/components/CourseFilter';
import { EditDeckModal } from '../src/components/EditDeckModal';
import { ImportLoadingModal } from '../src/components/ImportLoadingModal';
import { PageRangeModal } from '../src/components/PageRangeModal';
import { RepairFlowHost } from '../src/components/RepairFlowHost';
import { LanguageSwitch } from '../src/components/LanguageSwitch';
import { pressedFeel } from '../src/components/pressed';
import { BottomBar, Screen } from '../src/components/Screen';
import { WelcomeView } from '../src/components/WelcomeView';
import { useI18n } from '../src/i18n/LocaleProvider';
import { filterOptions, keepFilter, listCategories, matchesFilter } from '../src/library/categories';
import type { CategoryFilter } from '../src/library/categories';
import { importErrorMessage, importPdf } from '../src/pdf/importPdf';
import type { PageRange, SectionChoice } from '../src/pdf/importPdf';
import { usePdfExtractor } from '../src/pdf/PdfBridge';
import { deleteSource } from '../src/pdf/sourceStore';
import { readDeckRepair } from '../src/repair/deckStore';
import { useRepairFlow } from '../src/repair/useRepairFlow';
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
  last: { correct: number; total: number } | null;
  /** Newest unfinished attempt that has at least one answer. */
  progress: { answered: number; total: number } | null;
  /** Smart Repair can be started for this deck. */
  repairable: boolean;
}

export default function Library() {
  const router = useRouter();
  const { t, locale, plural } = useI18n();
  const { extract, bridge } = usePdfExtractor();
  const dialog = useDialog();
  const [rows, setRows] = useState<DeckRow[] | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<{ current: number; total: number } | null>(null);
  const [rangeRequest, setRangeRequest] = useState<{ pageCount: number; resolve: (range: PageRange | null) => void } | null>(null);
  const [menuDeck, setMenuDeck] = useState<Deck | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [editDeck, setEditDeck] = useState<Deck | null>(null);
  const [filter, setFilter] = useState<CategoryFilter>(null);
  const deckCategories = rows?.map((row) => row.deck.category) ?? [];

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
          last: last ? { correct: last.correct, total: last.total } : null,
          progress: open && open.answered > 0 ? { answered: open.answered, total: open.total } : null,
          // Optional extra: a failure here must not hide the library.
          repairable: await readDeckRepair(deck.id).then((r) => r.offer !== null, () => false),
        };
      }),
    );
    setRows(loaded);
    setFilter((current) => keepFilter(current, filterOptions(loaded.map((row) => row.deck.category))));
    // Existing users who already have decks never need the welcome view.
    setWelcome(loaded.length === 0 && (await getSetting(db, 'welcome_seen')) === null);
  }, []);

  const repair = useRepairFlow(refresh);

  useFocusEffect(
    useCallback(() => {
      refresh().catch((error: unknown) => dialog.error(t('databaseError'), importErrorMessage(error, t)));
    }, [refresh, t, dialog]),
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
      dialog.error(title, importErrorMessage(error, t));
    } finally {
      setBusy(false);
      setImporting(false);
      setOcrProgress(null);
    }
  };

  /** Several tests in one PDF. The spinner is hidden while the user chooses; the back button cancels. */
  const chooseSections = (count: number) =>
    new Promise<SectionChoice | null>((resolve) => {
      setImporting(false);
      const pick = (choice: SectionChoice) => () => {
        setImporting(true);
        resolve(choice);
      };
      dialog.show({
        kind: 'info',
        title: t('sectionsTitle'),
        message: t('sectionsBody', { count }),
        actions: [
          { label: t('sectionsFirst'), tone: 'primary', onPress: pick('first') },
          { label: t('sectionsAll', { count }), tone: 'secondary', onPress: pick('all') },
          { label: t('cancel'), tone: 'secondary', onPress: () => resolve(null) },
        ],
        onDismiss: () => resolve(null),
      });
    });

  const onImport = () =>
    guard(t('importFailed'), async () => {
      const result = await importPdf(await getDatabase(), extract, {
        onPicked: () => setImporting(true),
        // Scanned PDF: hide the spinner while the user picks the pages to scan.
        choosePageRange: (pageCount) =>
          new Promise<PageRange | null>((resolve) => {
            setImporting(false);
            setRangeRequest({ pageCount, resolve });
          }),
        onOcrProgress: (current, total) => {
          setImporting(true);
          setOcrProgress({ current, total });
        },
        chooseSections,
      });
      if (!result) return;
      // A new deck has no course: a course filter would hide it.
      setFilter(null);
      await markWelcomeSeen();
      // Several new decks: stay in the library, where all of them are listed.
      if (result.deckCount > 1) await refresh();
      else await openQuiz(result.deckId, { imported: true });
    });

  const onSample = () =>
    guard(t('importFailed'), async () => {
      const deckId = await saveParsedExam(await getDatabase(), sampleExam(locale), t('sampleSource'));
      setFilter(null);
      await markWelcomeSeen();
      await openQuiz(deckId);
    });

  const confirmDelete = (deck: Deck) =>
    dialog.show({
      kind: 'destructive',
      title: t('deleteDeckTitle'),
      message: t('deleteDeckBody', { title: deck.title }),
      actions: [
        { label: t('cancel'), tone: 'secondary' },
        {
          label: t('deleteDeck'),
          tone: 'danger',
          onPress: () => {
            (async () => {
              await deleteDeck(await getDatabase(), deck.id);
              deleteSource(deck.id);
              await refresh();
            })().catch((error: unknown) => dialog.error(t('deleteFailed'), importErrorMessage(error, t)));
          },
        },
      ],
    });

  const menuActions = (deck: Deck): SheetAction[] => [
    { label: t('startExam'), icon: 'timer-outline', onPress: () => void openQuiz(deck.id, { exam: true }).catch((e: unknown) => dialog.error(t('unknownError'), importErrorMessage(e, t))) },
    { label: t('historyOptions'), icon: 'time-outline', onPress: () => router.push(`/deck/${deck.id}`) },
    { label: t('editQuestions'), icon: 'create-outline', onPress: () => router.push(`/deck/questions/${deck.id}`) },
    { label: t('editDeck'), icon: 'pricetag-outline', onPress: () => setEditDeck(deck) },
    ...(rows?.some((row) => row.deck.id === deck.id && row.repairable)
      ? [{ label: t('repairTitle'), icon: 'sparkles-outline' as const, onPress: () => repair.request(deck.id) }]
      : []),
    { label: t('deleteDeck'), icon: 'trash-outline', destructive: true, onPress: () => confirmDelete(deck) },
  ];

  const statuses = (row: DeckRow): { label: string; tone: BadgeTone }[] => {
    const badges: { label: string; tone: BadgeTone }[] = [];
    if (row.progress) badges.push({ label: t('inProgressCount', row.progress), tone: 'accent' });
    if (row.last) {
      const label = `${t('lastScore', { score: `${row.last.correct}/${row.last.total}` })} • ${plural('attempts', row.attempts)}`;
      badges.push({ label, tone: row.last.total > 0 && row.last.correct / row.last.total >= 0.5 ? 'good' : 'warn' });
    }
    return badges.length > 0 ? badges : [{ label: t('notAttempted'), tone: 'neutral' }];
  };

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>QSlice</Text>
          <Text style={styles.subtitle}>{t('tagline')}</Text>
        </View>
        <IconButton name="information-circle-outline" label={t('aboutOpen')} onPress={() => setAboutOpen(true)} />
        <LanguageSwitch />
      </View>
      {welcome ? (
        <WelcomeView busy={busy} onImport={() => void onImport()} onSample={() => void onSample()} onSkip={() => void markWelcomeSeen().catch(() => setWelcome(false))} />
      ) : (
        <>
          <CourseFilter options={filterOptions(deckCategories)} selected={filter} onSelect={setFilter} />
          <FlatList
            data={rows?.filter((row) => matchesFilter(row.deck.category, filter)) ?? []}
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
                style={({ pressed }) => [styles.card, pressed && pressedFeel]}
                onPress={() => void openQuiz(item.deck.id).catch((e: unknown) => dialog.error(t('unknownError'), importErrorMessage(e, t)))}
              >
                <View style={styles.cardBody}>
                  {item.deck.category ? <Text style={styles.course} numberOfLines={1}>{item.deck.category}</Text> : null}
                  <Text style={styles.cardTitle} numberOfLines={2}>{item.deck.title}</Text>
                  <View style={styles.badges}>
                    <Badge label={plural('questions', item.deck.questionCount)} />
                    {statuses(item).map((badge) => <Badge key={badge.label} label={badge.label} tone={badge.tone} />)}
                  </View>
                  {item.progress ? (
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${Math.round((item.progress.answered / Math.max(item.progress.total, 1)) * 100)}%` }]} />
                    </View>
                  ) : null}
                </View>
                <IconButton name="ellipsis-horizontal" label={t('moreOptions')} onPress={() => setMenuDeck(item.deck)} />
              </Pressable>
            )}
          />
          <BottomBar>
            <Button title={t('importPdf')} icon="add-circle-outline" onPress={() => void onImport()} disabled={busy} flex />
          </BottomBar>
        </>
      )}
      <ActionSheet
        visible={menuDeck !== null}
        title={menuDeck?.title}
        actions={menuDeck ? menuActions(menuDeck) : []}
        onClose={() => setMenuDeck(null)}
      />
      <PageRangeModal
        pageCount={rangeRequest?.pageCount ?? null}
        onConfirm={(span) => {
          rangeRequest?.resolve({ start: span.start, end: span.end });
          setRangeRequest(null);
        }}
        onCancel={() => {
          rangeRequest?.resolve(null);
          setRangeRequest(null);
        }}
      />
      <EditDeckModal
        deck={editDeck}
        categories={listCategories(deckCategories)}
        onClose={() => setEditDeck(null)}
        onSaved={() => void refresh().catch((error: unknown) => dialog.error(t('databaseError'), importErrorMessage(error, t)))}
      />
      <AboutModal visible={aboutOpen} onClose={() => setAboutOpen(false)} />
      <ImportLoadingModal visible={importing} progress={ocrProgress} />
      <RepairFlowHost flow={repair} />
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
  course: { color: colors.accent, fontSize: font.small, fontWeight: '700' },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: colors.tint, overflow: 'hidden' },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
});

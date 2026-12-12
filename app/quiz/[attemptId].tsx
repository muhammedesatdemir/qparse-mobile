import { Ionicons } from '@expo/vector-icons';
import { unexpectedErrorMessage } from '../../src/i18n/errorMessage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet } from '../../src/components/ActionSheet';
import { useDialog } from '../../src/components/AppDialog';
import { AttemptSummaryCard } from '../../src/components/AttemptSummaryCard';
import { Banner } from '../../src/components/Banner';
import { Button, IconButton } from '../../src/components/Button';
import { EditQuestionModal } from '../../src/components/EditQuestionModal';
import { QuestionCard } from '../../src/components/QuestionCard';
import { QuestionNavigator } from '../../src/components/QuestionNavigator';
import { RepairFlowHost } from '../../src/components/RepairFlowHost';
import { RepairStrip } from '../../src/components/RepairStrip';
import { BottomBar, Screen } from '../../src/components/Screen';
import { TopBar } from '../../src/components/TopBar';
import type { OptionLabel } from '../../src/core/parser/types';
import { useI18n } from '../../src/i18n/LocaleProvider';
import { answerHaptic } from '../../src/quiz/haptics';
import { isRevealed, questionStatus } from '../../src/quiz/status';
import { useQuiz } from '../../src/quiz/useQuiz';
import { useDeckRepair } from '../../src/repair/useDeckRepair';
import { getDatabase, startAttempt } from '../../src/storage';
import type { AttemptMode, StoredQuestion } from '../../src/storage';
import { colors, font, layout, radius, space } from '../../src/theme/tokens';

type Phase = 'quiz' | 'summary' | 'review';

export default function QuizScreen() {
  const { attemptId, imported } = useLocalSearchParams<{ attemptId: string; imported?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const dialog = useDialog();
  const { data, failed, reload, answer, finish } = useQuiz(Number(attemptId));
  const [view, setView] = useState<AttemptMode | null>(null);
  const [phaseOverride, setPhaseOverride] = useState<Phase | null>(null);
  const [index, setIndex] = useState(0);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [editing, setEditing] = useState<StoredQuestion | null>(null);

  const report = useCallback(
    (title: string) => (e: unknown) => dialog.error(title, unexpectedErrorMessage(e, t)),
    [t, dialog],
  );

  // Stable for every card: the style is fixed for an attempt, so a ref avoids re-creating this per answer.
  const style = data?.attempt.style;
  const select = useCallback(
    (question: StoredQuestion, option: OptionLabel) => {
      answer(question.id, option)
        .then((isCorrect) => {
          if (style === 'practice' && question.correctOption !== null) answerHaptic(isCorrect);
        })
        .catch(report(t('couldNotSave')));
    },
    [answer, report, style, t],
  );
  const edit = useCallback((question: StoredQuestion) => setEditing(question), []);
  const repair = useDeckRepair(data?.deck.id, reload);

  if (failed) return <Screen><TopBar title="QSlice" onBack={() => router.back()} /><Text style={styles.centered}>{t('loadFailed')}</Text></Screen>;
  if (!data) return <Screen><View style={styles.center}><ActivityIndicator color={colors.ink} /></View></Screen>;

  const { attempt, deck, questions, answers, summary } = data;
  const phase: Phase = phaseOverride ?? (attempt.finishedAt ? 'summary' : 'quiz');
  const currentView = view ?? attempt.mode;
  const showAll = phase !== 'quiz';
  const revealedFor = (q: StoredQuestion) => isRevealed(attempt.style, answers.has(q.id), showAll);
  const missingAnswers = questions.filter((q) => !q.isCancelled && q.correctOption === null).length;
  const showBanner = imported === '1' && !bannerDismissed && missingAnswers > 0 && phase === 'quiz';

  const cardFor = (q: StoredQuestion, interactive: boolean) => {
    const reveal = revealedFor(q);
    return (
      <QuestionCard
        question={q}
        selected={answers.get(q.id)?.selectedOption ?? null}
        reveal={reveal}
        onSelect={interactive && !reveal ? select : undefined}
        onEdit={edit}
      />
    );
  };

  const toDeck = () => router.dismissTo(`/deck/${deck.id}`);
  const startFresh = async () => {
    const id = await startAttempt(await getDatabase(), deck.id, currentView, attempt.style);
    router.replace(`/quiz/${id}`);
  };
  const confirmFinish = () => {
    const blank = summary.total - summary.answered;
    dialog.show({
      kind: blank > 0 ? 'warning' : 'info',
      title: t('finishTitle'),
      message: blank > 0 ? t('finishBlank', { n: blank }) : t('finishSeeResults'),
      actions: [
        { label: t('keepGoing'), tone: 'secondary' },
        { label: t('finish'), tone: 'primary', onPress: () => void finish().then(() => setPhaseOverride('summary')).catch(report(t('couldNotFinish'))) },
      ],
    });
  };

  const modal = (
    <>
      <EditQuestionModal question={editing} onClose={() => setEditing(null)} onSaved={() => void reload()} onRepair={repair.start} repairContinues={repair.status.turnsUsed > 0} />
      <RepairFlowHost flow={repair.flow} />
    </>
  );

  if (phase === 'summary') {
    return (
      <Screen>
        <TopBar title={t('results')} subtitle={deck.title} onBack={toDeck} />
        <ScrollView contentContainerStyle={styles.content}>
          <AttemptSummaryCard correct={summary.correct} incorrect={summary.incorrect} blank={summary.total - summary.answered} total={summary.total} />
        </ScrollView>
        <BottomBar>
          <View style={styles.stack}>
            <Button title={t('retryAll')} icon="refresh" onPress={() => void startFresh().catch(report(t('couldNotRestart')))} />
            <Button title={t('reviewAnswers')} variant="secondary" icon="eye-outline" onPress={() => setPhaseOverride('review')} />
            <Button title={t('backToDeck')} variant="secondary" onPress={toDeck} />
          </View>
        </BottomBar>
        {modal}
      </Screen>
    );
  }

  if (phase === 'review') {
    return (
      <Screen>
        <TopBar title={t('reviewAnswers')} subtitle={deck.title} onBack={() => setPhaseOverride('summary')} />
        <FlatList
          data={questions}
          keyExtractor={(q) => String(q.id)}
          contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom, space.lg) }]}
          renderItem={({ item }) => cardFor(item, false)}
        />
        {modal}
      </Screen>
    );
  }

  // A revert can remove recovered questions, so the position is clamped.
  const at = Math.min(index, questions.length - 1);
  const question = questions[at];
  const progress = summary.total === 0 ? 0 : summary.answered / summary.total;
  const last = at >= questions.length - 1;

  return (
    <Screen>
      <View style={styles.bar}>
        <IconButton name="chevron-back" label={t('back')} onPress={() => router.back()} />
        {currentView === 'focus' ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('jumpToQuestion')} onPress={() => setNavigatorOpen(true)} style={styles.counter}>
            <Text style={styles.counterText}>{at + 1} / {questions.length}</Text>
            <Ionicons name="grid-outline" size={18} color={colors.ink} />
          </Pressable>
        ) : (
          <Text style={styles.answeredText}>{t('answeredCount', { answered: summary.answered, total: summary.total })}</Text>
        )}
        <View style={styles.grow} />
        <IconButton name={currentView === 'focus' ? 'list-outline' : 'document-text-outline'} label={t('switchView')} onPress={() => setView(currentView === 'focus' ? 'list' : 'focus')} />
        <IconButton name="ellipsis-horizontal" label={t('moreOptions')} onPress={() => setMenuOpen(true)} />
      </View>
      <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} /></View>
      {showBanner ? <Banner text={t('bannerNoAnswer', { n: missingAnswers })} onDismiss={() => setBannerDismissed(true)} /> : null}
      {repair.start && repair.status.suggest ? (
        <View style={styles.suggestion}>
          <RepairStrip text={t('repairStrip')} onPress={repair.start} onDismiss={repair.dismissSuggestion} />
        </View>
      ) : null}

      {currentView === 'focus' && question ? (
        <>
          <ScrollView contentContainerStyle={styles.content}>{cardFor(question, true)}</ScrollView>
          <BottomBar>
            <Button title={t('previous')} variant="secondary" icon="chevron-back" flex disabled={at === 0} onPress={() => setIndex(at - 1)} />
            {last ? <Button title={t('finish')} icon="checkmark" flex onPress={confirmFinish} /> : <Button title={t('next')} icon="chevron-forward" flex onPress={() => setIndex(at + 1)} />}
          </BottomBar>
          <QuestionNavigator
            visible={navigatorOpen}
            current={at}
            onPick={setIndex}
            onClose={() => setNavigatorOpen(false)}
            items={questions.map((q) => ({ number: q.number, status: questionStatus(q, answers.get(q.id), revealedFor(q)) }))}
          />
        </>
      ) : (
        <>
          <FlatList data={questions} keyExtractor={(q) => String(q.id)} contentContainerStyle={styles.list} renderItem={({ item }) => cardFor(item, true)} />
          <BottomBar><Button title={t('finish')} icon="checkmark" flex onPress={confirmFinish} /></BottomBar>
        </>
      )}
      <ActionSheet
        visible={menuOpen}
        actions={[
          ...(repair.start ? [{ label: t('repairTitle'), icon: 'sparkles-outline' as const, onPress: repair.start }] : []),
          { label: t('menuRestart'), icon: 'refresh', onPress: () => void startFresh().catch(report(t('couldNotRestart'))) },
          { label: t('menuFinish'), icon: 'checkmark-done', onPress: confirmFinish },
        ]}
        onClose={() => setMenuOpen(false)}
      />
      {modal}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centered: { textAlign: 'center', color: colors.muted, padding: space.xl },
  bar: { minHeight: layout.minTouch + space.sm, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm },
  grow: { flex: 1 },
  counter: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.border },
  counterText: { fontSize: font.body, fontWeight: '700', color: colors.ink },
  answeredText: { flexShrink: 1, fontSize: font.body, fontWeight: '700', color: colors.ink, paddingHorizontal: space.sm },
  track: { height: 3, backgroundColor: colors.border },
  fill: { height: 3, backgroundColor: colors.accent },
  content: { padding: space.lg, gap: space.lg },
  list: { padding: space.lg, gap: space.lg },
  stack: { flex: 1, gap: space.sm },
  suggestion: { marginHorizontal: space.lg, marginTop: space.sm },
});

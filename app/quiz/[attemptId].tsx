import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AttemptSummaryCard } from '../../src/components/AttemptSummaryCard';
import { Button, IconButton } from '../../src/components/Button';
import { EditQuestionModal } from '../../src/components/EditQuestionModal';
import { QuestionCard } from '../../src/components/QuestionCard';
import { QuestionNavigator } from '../../src/components/QuestionNavigator';
import { BottomBar, Screen } from '../../src/components/Screen';
import { TopBar } from '../../src/components/TopBar';
import type { OptionLabel } from '../../src/core/parser/types';
import { isRevealed, questionStatus } from '../../src/quiz/status';
import { useQuiz } from '../../src/quiz/useQuiz';
import type { QuizData } from '../../src/quiz/useQuiz';
import { getDatabase, startAttempt } from '../../src/storage';
import type { AttemptMode, StoredQuestion } from '../../src/storage';
import { colors, font, layout, radius, space } from '../../src/theme/tokens';

type Phase = 'quiz' | 'summary' | 'review';

const report = (title: string) => (error: unknown) =>
  Alert.alert(title, error instanceof Error ? error.message : 'Something went wrong.');

export default function QuizScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data, error, reload, answer, finish } = useQuiz(Number(attemptId));
  const [view, setView] = useState<AttemptMode | null>(null);
  const [phaseOverride, setPhaseOverride] = useState<Phase | null>(null);
  const [index, setIndex] = useState(0);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [editing, setEditing] = useState<StoredQuestion | null>(null);

  if (error) return <Screen><TopBar title="Quiz" onBack={() => router.back()} /><Text style={styles.centered}>{error}</Text></Screen>;
  if (!data) return <Screen><View style={styles.center}><ActivityIndicator color={colors.brand} /></View></Screen>;

  const { attempt, deck, questions, answers, summary } = data;
  const phase: Phase = phaseOverride ?? (attempt.finishedAt ? 'summary' : 'quiz');
  const currentView = view ?? attempt.mode;
  const showAll = phase !== 'quiz';
  const revealedFor = (q: StoredQuestion) => isRevealed(attempt.style, answers.has(q.id), showAll);

  const select = (q: StoredQuestion, option: OptionLabel) => answer(q.id, option).catch(report('Could not save answer'));
  const cardFor = (q: StoredQuestion, interactive: boolean) => (
    <QuestionCard
      question={q}
      selected={answers.get(q.id)?.selectedOption ?? null}
      reveal={revealedFor(q)}
      onSelect={interactive && !revealedFor(q) ? (option) => void select(q, option) : undefined}
      onEdit={() => setEditing(q)}
    />
  );

  const startFresh = async () => {
    const id = await startAttempt(await getDatabase(), deck.id, currentView, attempt.style);
    router.replace(`/quiz/${id}`);
  };
  const confirmFinish = () => {
    const blank = summary.total - summary.answered;
    Alert.alert('Finish attempt?', blank > 0 ? `${blank} question(s) are still unanswered.` : 'See your results.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Finish', onPress: () => finish().then(() => setPhaseOverride('summary')).catch(report('Could not finish')) },
    ]);
  };
  const openMenu = () =>
    Alert.alert('Attempt', undefined, [
      { text: 'Finish attempt', onPress: confirmFinish },
      { text: 'Restart (new attempt)', style: 'destructive', onPress: () => void startFresh().catch(report('Could not restart')) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const modal = <EditQuestionModal question={editing} onClose={() => setEditing(null)} onSaved={() => void reload()} />;

  if (phase === 'summary') {
    return (
      <Screen>
        <TopBar title="Results" subtitle={deck.title} onBack={() => router.dismissTo(`/deck/${deck.id}`)} />
        <ScrollView contentContainerStyle={styles.content}>
          <AttemptSummaryCard correct={summary.correct} incorrect={summary.incorrect} blank={summary.total - summary.answered} total={summary.total} />
        </ScrollView>
        <BottomBar>
          <View style={styles.stack}>
            <Button title="Retry All (Fresh Attempt)" icon="refresh" onPress={() => void startFresh().catch(report('Could not restart'))} />
            <Button title="Review Answers" variant="secondary" icon="eye-outline" onPress={() => setPhaseOverride('review')} />
            <Button title="Back to Deck" variant="secondary" onPress={() => router.dismissTo(`/deck/${deck.id}`)} />
          </View>
        </BottomBar>
        {modal}
      </Screen>
    );
  }

  if (phase === 'review') {
    return (
      <Screen>
        <TopBar title="Review answers" subtitle={deck.title} onBack={() => setPhaseOverride('summary')} />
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

  const question = questions[Math.min(index, questions.length - 1)];
  const progress = summary.total === 0 ? 0 : summary.answered / summary.total;
  const last = index >= questions.length - 1;

  return (
    <Screen>
      <View style={styles.bar}>
        <IconButton name="chevron-back" label="Back" onPress={() => router.back()} />
        {currentView === 'focus' ? (
          <Pressable accessibilityLabel="Jump to question" onPress={() => setNavigatorOpen(true)} style={styles.counter}>
            <Text style={styles.counterText}>{index + 1} / {questions.length}</Text>
          </Pressable>
        ) : (
          <Text style={styles.counterText}>{summary.answered} / {summary.total} answered</Text>
        )}
        <View style={styles.grow} />
        <IconButton name={currentView === 'focus' ? 'list-outline' : 'albums-outline'} label="Switch view" onPress={() => setView(currentView === 'focus' ? 'list' : 'focus')} />
        {currentView === 'focus' && question ? <IconButton name="create-outline" label="Edit question" onPress={() => setEditing(question)} /> : null}
        <IconButton name="flag-outline" label="Finish or restart" onPress={openMenu} />
      </View>
      <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} /></View>

      {currentView === 'focus' && question ? (
        <>
          <ScrollView contentContainerStyle={styles.content}>{cardFor(question, true)}</ScrollView>
          <BottomBar>
            <Button title="Previous" variant="secondary" icon="chevron-back" flex disabled={index === 0} onPress={() => setIndex(index - 1)} />
            {last ? <Button title="Finish" icon="checkmark" flex onPress={confirmFinish} /> : <Button title="Next" icon="chevron-forward" flex onPress={() => setIndex(index + 1)} />}
          </BottomBar>
          <QuestionNavigator
            visible={navigatorOpen}
            current={index}
            onPick={setIndex}
            onClose={() => setNavigatorOpen(false)}
            items={questions.map((q) => ({ number: q.number, status: questionStatus(q, answers.get(q.id), revealedFor(q)) }))}
          />
        </>
      ) : (
        <>
          <FlatList
            data={questions}
            keyExtractor={(q) => String(q.id)}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => cardFor(item, true)}
          />
          <BottomBar><Button title="Finish" icon="checkmark" flex onPress={confirmFinish} /></BottomBar>
        </>
      )}
      {modal}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centered: { textAlign: 'center', color: colors.muted, padding: space.xl },
  bar: { minHeight: layout.minTouch + space.sm, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm },
  grow: { flex: 1 },
  counter: { minHeight: layout.minTouch, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.brandSoft },
  counterText: { fontSize: font.body, fontWeight: '700', color: colors.brand },
  track: { height: 4, backgroundColor: colors.border },
  fill: { height: 4, backgroundColor: colors.brand },
  content: { padding: space.lg, gap: space.lg },
  list: { padding: space.lg, gap: space.lg },
  stack: { flex: 1, gap: space.sm },
});

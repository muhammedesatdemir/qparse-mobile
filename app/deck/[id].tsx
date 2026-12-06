import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/Badge';
import { Button } from '../../src/components/Button';
import { BottomBar, Screen } from '../../src/components/Screen';
import { TopBar } from '../../src/components/TopBar';
import { formatDate } from '../../src/quiz/status';
import { getDatabase, getDeckWithQuestions, listAttemptSummaries, startAttempt } from '../../src/storage';
import type { AttemptMode, AttemptStyle, AttemptWithScore, Deck, StoredQuestion } from '../../src/storage';
import { colors, font, layout, radius, shadow, space } from '../../src/theme/tokens';

export default function DeckSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const deckId = Number(id);
  const router = useRouter();
  const [data, setData] = useState<{ deck: Deck; questions: StoredQuestion[]; attempts: AttemptWithScore[] } | null>(null);
  const [style, setStyle] = useState<AttemptStyle>('practice');
  const [view, setView] = useState<AttemptMode>('focus');

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const db = await getDatabase();
        const loaded = await getDeckWithQuestions(db, deckId);
        if (!loaded) return router.back();
        setData({ ...loaded, attempts: await listAttemptSummaries(db, deckId) });
      })().catch((error: unknown) => Alert.alert('Could not load deck', error instanceof Error ? error.message : 'Unknown error.'));
    }, [deckId, router]),
  );

  if (!data) return <Screen><TopBar title="" onBack={() => router.back()} /></Screen>;

  const { deck, questions, attempts } = data;
  const cancelled = questions.filter((q) => q.isCancelled).length;
  const unanswered = questions.filter((q) => !q.isCancelled && q.correctOption === null).length;
  const unfinished = attempts.find((attempt) => attempt.finishedAt === null);

  const start = async () => {
    const attemptId = await startAttempt(await getDatabase(), deckId, view, style);
    router.push(`/quiz/${attemptId}`);
  };

  return (
    <Screen>
      <TopBar title={deck.title} subtitle={deck.sourceName} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.badges}>
          <Badge label={`${deck.questionCount} questions`} tone="brand" />
          {cancelled > 0 ? <Badge label={`${cancelled} cancelled`} tone="warn" /> : null}
          {unanswered > 0 ? <Badge label={`${unanswered} without answer`} tone="warn" /> : null}
        </View>

        <Text style={styles.section}>Mode</Text>
        <View style={styles.row}>
          <Choice title="Practice" body="Instant feedback and solutions after each answer." selected={style === 'practice'} onPress={() => setStyle('practice')} />
          <Choice title="Exam" body="Answers stay hidden. Score and review at the end." selected={style === 'exam'} onPress={() => setStyle('exam')} />
        </View>

        <Text style={styles.section}>View</Text>
        <View style={styles.row}>
          <Choice title="Focus" body="One question at a time." selected={view === 'focus'} onPress={() => setView('focus')} />
          <Choice title="List" body="Scroll through all questions." selected={view === 'list'} onPress={() => setView('list')} />
        </View>

        <Button title="Review / Edit Questions" variant="secondary" icon="create-outline" onPress={() => router.push(`/deck/questions/${deckId}`)} />

        <Text style={styles.section}>Attempt history</Text>
        {attempts.length === 0 ? <Text style={styles.muted}>No attempts yet.</Text> : null}
        {attempts.map((attempt) => (
          <Pressable key={attempt.id} style={styles.attempt} onPress={() => router.push(`/quiz/${attempt.id}`)}>
            <View style={styles.attemptText}>
              <Text style={styles.attemptDate}>{formatDate(attempt.startedAt)}</Text>
              <Text style={styles.muted}>{attempt.style === 'exam' ? 'Exam' : 'Practice'} • {attempt.mode === 'list' ? 'List' : 'Focus'}</Text>
            </View>
            <Text style={styles.score}>{attempt.finishedAt ? `${attempt.correct}/${attempt.total}` : `In progress ${attempt.answered}/${attempt.total}`}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <BottomBar>
        {unfinished ? <Button title="Continue" variant="secondary" icon="play" flex onPress={() => router.push(`/quiz/${unfinished.id}`)} /> : null}
        <Button title="Start New Attempt" icon="refresh" flex onPress={() => void start()} />
      </BottomBar>
    </Screen>
  );
}

function Choice({ title, body, selected, onPress }: { title: string; body: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceOn]}>
      <Text style={[styles.choiceTitle, selected && styles.choiceTitleOn]}>{title}</Text>
      <Text style={styles.muted}>{body}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  section: { fontSize: font.small, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', marginTop: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  choice: { flex: 1, minHeight: layout.minTouch, gap: space.xs, padding: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  choiceOn: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  choiceTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  choiceTitleOn: { color: colors.brand },
  muted: { color: colors.muted, fontSize: font.small },
  attempt: { minHeight: layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.card, ...shadow },
  attemptText: { flex: 1 },
  attemptDate: { fontWeight: '600', color: colors.text },
  score: { fontSize: font.body, fontWeight: '700', color: colors.brand },
});

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { unexpectedErrorMessage } from '../../src/i18n/errorMessage';
import { useCallback, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDialog } from '../../src/components/AppDialog';
import { pressedFeel } from '../../src/components/pressed';
import { Badge } from '../../src/components/Badge';
import { Button } from '../../src/components/Button';
import { BottomBar, Screen } from '../../src/components/Screen';
import { TopBar } from '../../src/components/TopBar';
import { useI18n } from '../../src/i18n/LocaleProvider';
import { formatDate } from '../../src/quiz/status';
import { getDatabase, getDeckWithQuestions, listAttemptSummaries, startAttempt } from '../../src/storage';
import type { AttemptMode, AttemptStyle, AttemptWithScore, Deck, StoredQuestion } from '../../src/storage';
import { colors, font, layout, radius, shadow, space } from '../../src/theme/tokens';

export default function DeckSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const deckId = Number(id);
  const router = useRouter();
  const { t, locale, plural } = useI18n();
  const dialog = useDialog();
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
      })().catch((error: unknown) => dialog.error(t('loadFailed'), unexpectedErrorMessage(error, t)));
    }, [deckId, router, t, dialog]),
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
          <Badge label={plural('questions', deck.questionCount)} tone="ink" />
          {cancelled > 0 ? <Badge label={t('cancelledCount', { n: cancelled })} tone="warn" /> : null}
          {unanswered > 0 ? <Badge label={t('noAnswerCount', { n: unanswered })} tone="warn" /> : null}
        </View>

        <Text style={styles.section}>{t('modeTitle')}</Text>
        <View style={styles.row}>
          <Choice title={t('practiceTitle')} body={t('practiceBody')} selected={style === 'practice'} onPress={() => setStyle('practice')} />
          <Choice title={t('examTitle')} body={t('examBody')} selected={style === 'exam'} onPress={() => setStyle('exam')} />
        </View>

        <Text style={styles.section}>{t('viewTitle')}</Text>
        <View style={styles.row}>
          <Choice title={t('focusTitle')} body={t('focusBody')} selected={view === 'focus'} onPress={() => setView('focus')} />
          <Choice title={t('listTitle')} body={t('listBody')} selected={view === 'list'} onPress={() => setView('list')} />
        </View>

        <Button title={t('reviewEdit')} variant="secondary" icon="create-outline" onPress={() => router.push(`/deck/questions/${deckId}`)} />

        <Text style={styles.section}>{t('attemptHistory')}</Text>
        {attempts.length === 0 ? <Text style={styles.muted}>{t('noAttempts')}</Text> : null}
        {attempts.map((attempt) => (
          <Pressable key={attempt.id} style={({ pressed }) => [styles.attempt, pressed && pressedFeel]} onPress={() => router.push(`/quiz/${attempt.id}`)}>
            <View style={styles.attemptText}>
              <Text style={styles.attemptDate}>{formatDate(attempt.startedAt, locale)}</Text>
              <Text style={styles.muted}>{attempt.style === 'exam' ? t('examTitle') : t('practiceTitle')} • {attempt.mode === 'list' ? t('listTitle') : t('focusTitle')}</Text>
            </View>
            <Text style={styles.score}>{attempt.finishedAt ? `${attempt.correct}/${attempt.total}` : t('inProgressScore', { answered: attempt.answered, total: attempt.total })}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <BottomBar>
        {unfinished ? <Button title={t('continue')} variant="secondary" icon="play" flex onPress={() => router.push(`/quiz/${unfinished.id}`)} /> : null}
        <Button title={t('startNewAttempt')} icon="refresh" flex onPress={() => void start()} />
      </BottomBar>
    </Screen>
  );
}

function Choice({ title, body, selected, onPress }: { title: string; body: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => [styles.choice, selected && styles.choiceOn, pressed && pressedFeel]}>
      {selected ? <Ionicons name="checkmark-circle" size={20} color={colors.accent} style={styles.check} /> : null}
      <Text style={[styles.choiceTitle, selected && styles.choiceTitleOn]}>{title}</Text>
      <Text style={styles.muted}>{body}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  section: { fontSize: font.small, fontWeight: '700', color: colors.muted, letterSpacing: 0.3, marginTop: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  choice: { flex: 1, minHeight: layout.minTouch, gap: space.xs, padding: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  choiceOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  check: { position: 'absolute', top: space.sm, right: space.sm },
  choiceTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  choiceTitleOn: { color: colors.accent },
  muted: { color: colors.muted, fontSize: font.small },
  attempt: { minHeight: layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.card, ...shadow },
  attemptText: { flex: 1 },
  attemptDate: { fontWeight: '600', color: colors.text },
  score: { fontSize: font.body, fontWeight: '700', color: colors.ink },
});

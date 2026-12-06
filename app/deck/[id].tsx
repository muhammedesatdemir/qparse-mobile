import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDatabase, getDeckWithQuestions } from '../../src/storage';
import type { Deck, StoredQuestion } from '../../src/storage';

/** Phase 4A review screen: shows what the parser produced. Becomes the quiz entry point in 4B. */
export default function DeckPreview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ deck: Deck; questions: StoredQuestion[] } | null | undefined>(undefined);

  useEffect(() => {
    (async () => setData(await getDeckWithQuestions(await getDatabase(), Number(id))))().catch(() => setData(null));
  }, [id]);

  if (data === undefined) return null;
  if (data === null) {
    return (
      <View style={styles.center}>
        <Text>Deck not found.</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: data.deck.title }} />
      <FlatList
        data={data.questions}
        keyExtractor={(question) => String(question.id)}
        contentContainerStyle={[
          styles.list,
          {
            paddingBottom: Math.max(insets.bottom, 16),
            paddingLeft: Math.max(insets.left, 16),
            paddingRight: Math.max(insets.right, 16),
          },
        ]}
        ListHeaderComponent={
          <Text style={styles.muted}>
            {data.deck.questionCount} questions · {data.deck.sourceName}
          </Text>
        }
        renderItem={({ item }) => <QuestionCard question={item} />}
      />
    </>
  );
}

function QuestionCard({ question }: { question: StoredQuestion }) {
  return (
    <View style={styles.card}>
      <Text style={styles.stem}>
        {question.number}. {question.text}
      </Text>
      {question.isCancelled && <Text style={styles.badge}>Cancelled in answer key</Text>}
      {!question.isCancelled && question.correctOption === null && <Text style={styles.badge}>No answer detected</Text>}
      {question.options.map((option) => {
        const correct = option.label === question.correctOption;
        return (
          <Text key={option.label} style={correct ? styles.correct : styles.option}>
            {option.label}) {option.text}
            {correct ? '  ✓' : ''}
          </Text>
        );
      })}
      {question.explanation !== null && (
        <View style={styles.explanation}>
          <Text style={styles.explanationTitle}>Solution</Text>
          <Text>{question.explanation}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingTop: 16, gap: 12 },
  muted: { color: '#666', marginBottom: 4 },
  card: { padding: 14, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: '#bbb', gap: 6 },
  stem: { fontSize: 16, fontWeight: '600' },
  badge: { color: '#b9770e', fontWeight: '600' },
  option: { color: '#333' },
  explanation: { marginTop: 4, padding: 10, borderRadius: 8, backgroundColor: '#f2f6fc', gap: 2 },
  explanationTitle: { fontWeight: '700', color: '#1f6feb' },
  correct: { color: '#1e8449', fontWeight: '700' },
});

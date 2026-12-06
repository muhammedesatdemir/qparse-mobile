import { StyleSheet, Text, View } from 'react-native';
import type { OptionLabel } from '../core/parser/types';
import type { StoredQuestion } from '../storage';
import { colors, font, radius, shadow, space } from '../theme/tokens';
import { Badge } from './Badge';
import { IconButton } from './Button';
import { OptionRow } from './OptionRow';
import type { OptionState } from './OptionRow';

interface QuestionCardProps {
  question: StoredQuestion;
  selected: OptionLabel | null;
  /** Show right/wrong marks and the solution. Never true before the user answered in practice mode. */
  reveal: boolean;
  /** Omit to make the options read-only. */
  onSelect?: (option: OptionLabel) => void;
  onEdit?: () => void;
}

function optionState(question: StoredQuestion, label: OptionLabel, selected: OptionLabel | null, reveal: boolean): OptionState {
  const isSelected = label === selected;
  if (!reveal || question.isCancelled || question.correctOption === null) return isSelected ? 'selected' : 'idle';
  if (isSelected) return label === question.correctOption ? 'correct' : 'wrong';
  return label === question.correctOption ? 'missed' : 'idle';
}

export function QuestionCard({ question, selected, reveal, onSelect, onEdit }: QuestionCardProps) {
  const canSelect = onSelect && !question.isCancelled;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.number}>Question {question.number}</Text>
        {question.isCancelled ? <Badge label="Cancelled Question" tone="warn" /> : null}
        {question.edited ? <Badge label="Edited" tone="neutral" /> : null}
        <View style={styles.spacer} />
        {onEdit ? <IconButton name="create-outline" label="Edit question" onPress={onEdit} color={colors.muted} /> : null}
      </View>
      <Text style={styles.stem}>{question.text}</Text>
      {question.isCancelled ? <Text style={styles.note}>This question was cancelled and is not counted in the score.</Text> : null}
      <View style={styles.options}>
        {question.options.map((option) => (
          <OptionRow
            key={option.label}
            label={option.label}
            text={option.text}
            state={optionState(question, option.label, selected, reveal)}
            onPress={canSelect ? () => onSelect(option.label) : undefined}
          />
        ))}
      </View>
      {reveal && question.explanation ? (
        <View style={styles.solution}>
          <Text style={styles.solutionTitle}>Solution</Text>
          <Text style={styles.solutionText}>{question.explanation}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, gap: space.md, ...shadow },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  spacer: { flex: 1 },
  number: { fontSize: font.small, fontWeight: '700', color: colors.brand, textTransform: 'uppercase' },
  stem: { fontSize: font.body + 1, lineHeight: 24, fontWeight: '600', color: colors.text },
  note: { color: colors.warn, fontSize: font.small },
  options: { gap: space.sm },
  solution: { backgroundColor: colors.brandSoft, borderRadius: radius.md, padding: space.md, gap: space.xs },
  solutionTitle: { fontWeight: '700', color: colors.brand },
  solutionText: { color: colors.text, fontSize: font.body, lineHeight: 22 },
});

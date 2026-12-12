import { memo, useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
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
  /** Omit to make the options read-only. Keep the reference stable (it is shared by every card). */
  onSelect?: (question: StoredQuestion, option: OptionLabel) => void;
  onEdit?: (question: StoredQuestion) => void;
}

function optionState(question: StoredQuestion, label: OptionLabel, selected: OptionLabel | null, reveal: boolean): OptionState {
  const isSelected = label === selected;
  if (!reveal || question.isCancelled || question.correctOption === null) return isSelected ? 'selected' : 'idle';
  if (isSelected) return label === question.correctOption ? 'correct' : 'wrong';
  return label === question.correctOption ? 'missed' : 'idle';
}

export const QuestionCard = memo(function QuestionCard({ question, selected, reveal, onSelect, onEdit }: QuestionCardProps) {
  const { t } = useI18n();
  const canSelect = onSelect !== undefined && !question.isCancelled;
  // Once the answer is shown, options that are neither picked nor correct fade back.
  const decided = reveal && !question.isCancelled && question.correctOption !== null;
  const press = useCallback((label: string) => onSelect?.(question, label as OptionLabel), [onSelect, question]);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        {/* Wraps on narrow screens, so two badges never push the edit button off the card. */}
        <View style={styles.labels}>
          <Text style={styles.number}>{t('questionNumber', { n: question.number })}</Text>
          {question.isCancelled ? <Badge label={t('cancelledBadge')} tone="warn" /> : null}
          {question.edited ? <Badge label={t('editedBadge')} tone="neutral" /> : null}
        </View>
        {onEdit ? <IconButton name="create-outline" label={t('editQuestion')} onPress={() => onEdit(question)} color={colors.faint} /> : null}
      </View>
      <Text style={styles.stem}>{question.text}</Text>
      {question.isCancelled ? <Text style={styles.note}>{t('cancelledNote')}</Text> : null}
      <View style={styles.options}>
        {question.options.map((option) => (
          <OptionRow
            key={option.label}
            label={option.label}
            text={option.text}
            state={optionState(question, option.label, selected, reveal)}
            dimmed={decided}
            onPress={canSelect ? press : undefined}
          />
        ))}
      </View>
      {reveal && question.explanation ? (
        <View style={styles.solution}>
          <Text style={styles.solutionTitle}>{t('solution')}</Text>
          <Text style={styles.solutionText}>{question.explanation}</Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, gap: space.md, borderWidth: 1, borderColor: colors.border, ...shadow },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  labels: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  number: { fontSize: font.small, fontWeight: '700', color: colors.muted, letterSpacing: 0.3 },
  stem: { fontSize: font.body + 1, lineHeight: 24, fontWeight: '600', color: colors.text },
  note: { color: colors.warn, fontSize: font.small },
  options: { gap: space.sm },
  solution: { backgroundColor: colors.tint, borderRadius: radius.md, padding: space.md, gap: space.xs, borderLeftWidth: 3, borderLeftColor: colors.ink },
  solutionTitle: { fontWeight: '700', color: colors.ink },
  solutionText: { color: colors.text, fontSize: font.body, lineHeight: 22 },
});

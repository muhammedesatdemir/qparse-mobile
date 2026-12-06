import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pressedFeel } from './pressed';
import { colors, font, layout, radius, space } from '../theme/tokens';

/** `missed` marks the correct option the user did not pick (or that was left unanswered). */
export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'missed';

const look: Record<OptionState, { bg: string; border: string; badge: string }> = {
  idle: { bg: colors.card, border: colors.border, badge: colors.muted },
  selected: { bg: colors.accentSoft, border: colors.accent, badge: colors.accent },
  correct: { bg: colors.correctSoft, border: colors.correct, badge: colors.correct },
  wrong: { bg: colors.wrongSoft, border: colors.wrong, badge: colors.wrong },
  missed: { bg: colors.correctSoft, border: colors.correct, badge: colors.correct },
};

interface OptionRowProps {
  label: string;
  text: string;
  state: OptionState;
  /** Fades an unpicked, non-correct option once the answer is shown. */
  dimmed?: boolean;
  /** Receives `label`; keep the reference stable so memoization holds. */
  onPress?: (label: string) => void;
}

export const OptionRow = memo(function OptionRow({ label, text, state, dimmed, onPress }: OptionRowProps) {
  const { bg, border, badge } = look[state];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: state === 'selected', disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress ? () => onPress(label) : undefined}
      style={({ pressed }) => [styles.row, { backgroundColor: bg, borderColor: border }, dimmed && state === 'idle' && styles.dimmed, pressed && onPress && pressedFeel]}
    >
      <View style={[styles.letter, { backgroundColor: badge }]}>
        <Text style={styles.letterText}>{label}</Text>
      </View>
      <Text style={styles.text}>{text}</Text>
      {state === 'correct' || state === 'missed' ? <Ionicons name="checkmark-circle" size={24} color={colors.correct} /> : null}
      {state === 'wrong' ? <Ionicons name="close-circle" size={24} color={colors.wrong} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    minHeight: layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  dimmed: { opacity: 0.55 },
  letter: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  letterText: { color: colors.onInk, fontWeight: '700' },
  text: { flex: 1, fontSize: font.body, color: colors.text },
});

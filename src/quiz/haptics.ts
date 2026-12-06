import * as Haptics from 'expo-haptics';

/** Light tap for a right answer, a firmer one for a wrong answer. Never throws (some devices have no motor). */
export function answerHaptic(correct: boolean): void {
  try {
    Haptics.impactAsync(correct ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  } catch {
    // Haptics are a nicety; ignore any failure.
  }
}

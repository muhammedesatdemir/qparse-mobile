import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, layout, radius, space } from '../theme/tokens';
import { pressedFeel } from './pressed';

/** One choice among several; long labels are cut to a single line. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && pressedFeel]}
    >
      <Text style={[styles.text, selected && styles.textOn]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { maxWidth: '100%', minHeight: layout.minTouch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  text: { fontWeight: '600', color: colors.text },
  textOn: { color: colors.onInk },
});

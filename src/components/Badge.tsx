import { StyleSheet, Text, View } from 'react-native';
import { colors, font, radius, space } from '../theme/tokens';

export type BadgeTone = 'neutral' | 'brand' | 'warn' | 'good' | 'bad';

const tones: Record<BadgeTone, { bg: string; fg: string }> = {
  neutral: { bg: colors.border, fg: colors.muted },
  brand: { bg: colors.brandSoft, fg: colors.brand },
  warn: { bg: colors.warnSoft, fg: colors.warn },
  good: { bg: colors.correctSoft, fg: colors.correct },
  bad: { bg: colors.wrongSoft, fg: colors.wrong },
};

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { bg, fg } = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill },
  text: { fontSize: font.small, fontWeight: '600' },
});

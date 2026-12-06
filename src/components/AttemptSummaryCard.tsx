import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, radius, shadow, space } from '../theme/tokens';

interface AttemptSummaryCardProps {
  correct: number;
  incorrect: number;
  blank: number;
  total: number;
}

export function AttemptSummaryCard({ correct, incorrect, blank, total }: AttemptSummaryCardProps) {
  const { t } = useI18n();
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  const ring = percent >= 70 ? colors.correct : percent >= 40 ? colors.warn : colors.wrong;
  return (
    <View style={styles.card}>
      <View style={[styles.ring, { borderColor: ring }]}>
        <Text style={styles.percent}>{percent}%</Text>
        <Text style={styles.score}>{correct}/{total}</Text>
      </View>
      <View style={styles.counts}>
        <Count label={t('correct')} value={correct} color={colors.correct} />
        <Count label={t('wrong')} value={incorrect} color={colors.wrong} />
        <Count label={t('blank')} value={blank} color={colors.muted} />
      </View>
    </View>
  );
}

function Count({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.count}>
      <Text style={[styles.countValue, { color }]}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.xl, alignItems: 'center', gap: space.xl, borderWidth: 1, borderColor: colors.border, ...shadow },
  ring: { width: 140, height: 140, borderRadius: 70, borderWidth: 12, alignItems: 'center', justifyContent: 'center' },
  percent: { fontSize: 32, fontWeight: '800', color: colors.text },
  score: { color: colors.muted },
  counts: { flexDirection: 'row', gap: space.xl },
  count: { alignItems: 'center', minWidth: 72 },
  countValue: { fontSize: font.title, fontWeight: '800' },
  countLabel: { color: colors.muted, fontSize: font.small },
});

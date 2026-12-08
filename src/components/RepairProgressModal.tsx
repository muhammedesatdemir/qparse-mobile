import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import type { MessageKey } from '../i18n';
import type { RepairStage } from '../repair/run';
import { colors, font, radius, space } from '../theme/tokens';

const STAGES: { stage: RepairStage; label: MessageKey }[] = [
  { stage: 'preparing', label: 'repairPreparing' },
  { stage: 'analyzing', label: 'repairAnalyzing' },
];

/** Two-step progress of a running Smart Repair. Cannot be dismissed. */
export function RepairProgressModal({ stage }: { stage: RepairStage | null }) {
  const { t } = useI18n();
  const current = STAGES.findIndex((entry) => entry.stage === stage);
  return (
    <Modal visible={stage !== null} transparent animationType="fade" onRequestClose={() => undefined}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('repairTitle')}</Text>
          {STAGES.map((entry, i) => (
            <View key={entry.stage} style={styles.row}>
              <View style={styles.mark}>
                {i === current ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Ionicons name={i < current ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={i < current ? colors.accent : colors.border} />
                )}
              </View>
              <Text style={[styles.step, i === current && styles.stepOn]}>{t(entry.label)}</Text>
            </View>
          ))}
          <Text style={styles.wait}>{t('repairWait')}</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.5)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: { width: '100%', maxWidth: 360, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.xl, gap: space.md },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  mark: { width: 24, alignItems: 'center' },
  step: { flex: 1, fontSize: font.body, color: colors.faint },
  stepOn: { color: colors.text, fontWeight: '600' },
  wait: { fontSize: font.small, color: colors.muted },
});

import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, space } from '../theme/tokens';

/** Locks the screen while a PDF is read and parsed on the device. Cannot be dismissed. */
export function ImportLoadingModal({ visible, progress }: { visible: boolean; progress?: { current: number; total: number } | null }) {
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => undefined}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ActivityIndicator size="large" color={colors.ink} />
          <Text style={styles.title}>{progress ? t('ocrScanning', progress) : t('importingTitle')}</Text>
          <Text style={styles.body}>{t('importingBody')}</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.5)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: { width: '100%', maxWidth: 320, backgroundColor: '#FFFFFF', borderRadius: 20, padding: space.xl, alignItems: 'center', gap: space.md },
  title: { fontSize: font.heading - 2, fontWeight: '700', color: colors.text, textAlign: 'center' },
  body: { fontSize: font.body, color: colors.muted, textAlign: 'center' },
});

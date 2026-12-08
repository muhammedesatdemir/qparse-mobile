import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, radius, space } from '../theme/tokens';
import { Button } from './Button';

/** Shown while a rewarded ad loads, so the screen never looks frozen. */
export function AdWaitModal({ visible, onCancel }: { visible: boolean; onCancel: () => void }) {
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ActivityIndicator size="large" color={colors.ink} />
          <Text style={styles.title}>{t('adPreparing')}</Text>
          <View style={styles.action}>
            <Button title={t('cancel')} variant="secondary" onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.5)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: { width: '100%', maxWidth: 320, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.xl, alignItems: 'center', gap: space.lg },
  title: { fontSize: font.body, fontWeight: '600', color: colors.text, textAlign: 'center' },
  action: { alignSelf: 'stretch' },
});

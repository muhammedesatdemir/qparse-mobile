import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/LocaleProvider';
import type { MessageKey } from '../i18n/en';
import { needsAdPrivacyOptions, showAdPrivacyOptions } from '../repair/ads';
import { colors, font, layout, radius, space } from '../theme/tokens';
import { Button } from './Button';

const SECTIONS: { title: MessageKey; body: MessageKey[] }[] = [
  { title: 'aboutPrivacyTitle', body: ['aboutPrivacyBody'] },
  { title: 'aboutOfflineTitle', body: ['aboutOfflineBody'] },
  { title: 'aboutLimitsTitle', body: ['aboutLimit1', 'aboutLimit2', 'aboutLimit3', 'aboutLimit4', 'aboutLimit5'] },
];

/** Static "About, privacy and limits" sheet. Honest summary of what the app does and does not do. */
export function AboutModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const version = Constants.expoConfig?.version ?? '';
  const [adChoices, setAdChoices] = useState(false);
  useEffect(() => {
    if (visible) void needsAdPrivacyOptions().then(setAdChoices);
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          <Text style={styles.title}>{t('aboutTitle')}</Text>
          <Text style={styles.version}>{t('aboutVersion', { version })}</Text>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {SECTIONS.map((section) => (
              <View key={section.title} style={styles.section}>
                <Text style={styles.heading}>{t(section.title)}</Text>
                {section.body.map((key) => (
                  <Text key={key} style={styles.body}>{section.body.length > 1 ? `• ${t(key)}` : t(key)}</Text>
                ))}
              </View>
            ))}
            <Text style={styles.own}>{t('aboutOwn')}</Text>
          </ScrollView>
          {adChoices ? (
            <Button title={t('adPrivacyChoices')} variant="secondary" onPress={() => void showAdPrivacyOptions().catch(console.warn)} />
          ) : null}
          <Button title={t('close')} variant="secondary" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.45)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: layout.maxWidth,
    maxHeight: '88%',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
  },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  version: { fontSize: font.small, color: colors.faint },
  scroll: { flexGrow: 0 },
  content: { gap: space.lg, paddingVertical: space.sm },
  section: { gap: space.xs },
  heading: { fontSize: font.body, fontWeight: '700', color: colors.text },
  body: { fontSize: font.body - 1, lineHeight: 21, color: colors.muted },
  own: { fontSize: font.small, color: colors.faint },
});

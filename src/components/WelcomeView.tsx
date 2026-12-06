import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/LocaleProvider';
import type { MessageKey } from '../i18n';
import { colors, font, layout, radius, space } from '../theme/tokens';
import { Button } from './Button';
import type { IconName } from './Button';

const points: { icon: IconName; key: MessageKey }[] = [
  { icon: 'document-text-outline', key: 'welcomePoint1' },
  { icon: 'flash-outline', key: 'welcomePoint2' },
  { icon: 'lock-closed-outline', key: 'welcomePoint3' },
];

interface WelcomeViewProps {
  busy: boolean;
  onImport: () => void;
  onSample: () => void;
  onSkip: () => void;
}

/** Single-screen first-run view: value proposition plus the two ways to start. */
export function WelcomeView({ busy, onImport, onSample, onSkip }: WelcomeViewProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <View style={styles.skipRow}>
        <Pressable accessibilityRole="button" onPress={onSkip} style={styles.skip}>
          <Text style={styles.skipText}>{t('skip')}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('welcomeTitle')}</Text>
        {points.map((point) => (
          <View key={point.key} style={styles.point}>
            <View style={styles.iconWrap}>
              <Ionicons name={point.icon} size={22} color={colors.ink} />
            </View>
            <Text style={styles.pointText}>{t(point.key)}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Button title={t('importPdf')} icon="add-circle-outline" onPress={onImport} loading={busy} />
        <Button title={t('trySample')} variant="secondary" onPress={onSample} disabled={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  skipRow: { alignItems: 'flex-end', paddingHorizontal: space.sm },
  skip: { minHeight: layout.minTouch, justifyContent: 'center', paddingHorizontal: space.md },
  skipText: { fontSize: font.body, fontWeight: '600', color: colors.muted },
  content: { padding: space.lg, gap: space.xl, flexGrow: 1, justifyContent: 'center' },
  title: { fontSize: font.title, fontWeight: '800', color: colors.text, lineHeight: 36 },
  point: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  iconWrap: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1, fontSize: font.body, lineHeight: 22, color: colors.text },
  actions: { gap: space.sm, padding: space.lg },
});

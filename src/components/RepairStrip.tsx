import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, layout, radius, space } from '../theme/tokens';
import { IconButton } from './Button';
import { pressedFeel } from './pressed';

/**
 * Thin, optional entry point into Smart Repair. One line where it fits; the text wraps rather than being cut
 * on narrow screens or with large system fonts.
 */
export function RepairStrip({ text, onPress, onDismiss }: { text: string; onPress: () => void; onDismiss?: () => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.strip}>
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, pressed && pressedFeel]}>
        <Ionicons name="sparkles-outline" size={16} color={colors.accent} />
        <Text style={styles.text}>{text}</Text>
      </Pressable>
      {onDismiss ? <IconButton name="close" label={t('dismiss')} color={colors.accent} onPress={onDismiss} /> : null}
    </View>
  );
}

/** Shown on a repaired deck: what happened, how to fix leftovers, and the way back while a backup exists. */
export function RepairDoneStrip({ canRevert, onRevert }: { canRevert: boolean; onRevert: () => void }) {
  const { t } = useI18n();
  return (
    <View style={[styles.strip, styles.done]}>
      <Text style={styles.note}>{t(canRevert ? 'repairDoneStrip' : 'repairUsedStrip')}</Text>
      {canRevert ? (
        <Pressable accessibilityRole="button" onPress={onRevert} style={({ pressed }) => [styles.link, pressed && pressedFeel]}>
          <Ionicons name="arrow-undo-outline" size={16} color={colors.accent} />
          <Text style={styles.linkText}>{t('repairRevert')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentSoft,
  },
  action: {
    flex: 1,
    minHeight: layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  text: { flex: 1, fontSize: font.small, fontWeight: '600', color: colors.accent },
  done: { flexWrap: 'wrap', paddingHorizontal: space.md, paddingVertical: space.sm, columnGap: space.md },
  note: { flexGrow: 1, flexShrink: 1, fontSize: font.small, color: colors.muted },
  link: { minHeight: layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  linkText: { flexShrink: 1, fontSize: font.small, fontWeight: '700', color: colors.accent },
});

import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MessageKey } from '../i18n';
import { useI18n } from '../i18n/LocaleProvider';
import type { RepairOffer } from '../repair/access';
import type { PendingRepair } from '../repair/useRepairFlow';
import { colors, font, layout, radius, space } from '../theme/tokens';
import { Button } from './Button';

const MESSAGES: Record<RepairOffer, MessageKey> = { free: 'repairOfferFree', credit: 'repairOfferCredit', ad: 'repairOfferAd' };
const BUTTONS: Record<RepairOffer, MessageKey> = { free: 'repairStartFree', credit: 'repairStartCredit', ad: 'repairStartAd' };

interface RepairConfirmSheetProps {
  pending: PendingRepair | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Everything the user should know before pages leave the device or an ad plays. */
export function RepairConfirmSheet({ pending, onConfirm, onCancel }: RepairConfirmSheetProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const scope = pending?.scope;
  const offer = pending?.offer ?? 'free';
  return (
    <Modal visible={pending !== null} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        {/* A sibling, not a parent, so it never competes with scrolling inside the sheet. */}
        <Pressable accessibilityLabel={t('cancel')} style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <Text style={styles.title}>{t('repairTitle')}</Text>
            {pending ? <Text style={styles.message}>{t(MESSAGES[pending.offer])}</Text> : null}
            {scope ? (
              <Text style={styles.message}>
                {t('repairBatch', { count: scope.picks.length, pages: scope.picks.map((pick) => pick.page).join(', ') })}
              </Text>
            ) : null}
            {scope && scope.nextPages > 0 ? <Text style={styles.small}>{t('repairNext', { remaining: scope.nextPages })}</Text> : null}
            {scope && scope.uncoveredPages > 0 ? (
              <View style={styles.warning}>
                <Ionicons name="warning" size={20} color={colors.warn} />
                <Text style={styles.warningText}>{t('repairUncovered', { remaining: scope.uncoveredPages })}</Text>
              </View>
            ) : null}
            <Text style={styles.small}>{t('repairDisclosure')}</Text>
            <Text style={styles.small}>{t('repairOnce')}</Text>
            <Text style={styles.footnote}>{t('repairFootnote')}</Text>
          </ScrollView>
          <Button title={t(BUTTONS[offer])} icon={offer === 'ad' ? 'play-circle-outline' : 'sparkles-outline'} onPress={onConfirm} />
          <Button title={t('cancel')} variant="secondary" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.45)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: layout.maxWidth,
    maxHeight: '90%',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
  },
  scroll: { flexGrow: 0 },
  content: { gap: space.md },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  message: { fontSize: font.body, lineHeight: 22, color: colors.text },
  warning: { flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.warnSoft },
  warningText: { flex: 1, fontSize: font.body - 1, lineHeight: 21, fontWeight: '600', color: colors.warn },
  small: { fontSize: font.small, color: colors.muted },
  footnote: { fontSize: font.small - 1, lineHeight: 17, color: colors.faint },
});

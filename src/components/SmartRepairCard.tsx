import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import type { MessageKey } from '../i18n';
import type { RepairOffer } from '../repair/access';
import type { SmartRepair } from '../repair/useSmartRepair';
import { colors, font, radius, space } from '../theme/tokens';
import { Button } from './Button';
import type { IconName } from './Button';

const OFFERS: Record<RepairOffer, { message: MessageKey; action: MessageKey; icon: IconName }> = {
  free: { message: 'repairOfferFree', action: 'repairStartFree', icon: 'sparkles-outline' },
  credit: { message: 'repairOfferCredit', action: 'repairStartCredit', icon: 'sparkles-outline' },
  ad: { message: 'repairOfferAd', action: 'repairStartAd', icon: 'play-circle-outline' },
};

/** Optional offer above the question list; nothing is sent or shown until the user presses its button. */
export const hasRepairCard = ({ availability }: SmartRepair): boolean => !!availability && (availability.offer !== null || availability.canRevert);

export function SmartRepairCard({ repair }: { repair: SmartRepair }) {
  const { t } = useI18n();
  const { availability, running, start, confirmRevert } = repair;
  if (!availability || (!availability.offer && !availability.canRevert)) return null;
  const offer = availability.offer ? OFFERS[availability.offer] : null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="sparkles" size={18} color={colors.accent} />
        <Text style={styles.title}>{t('repairTitle')}</Text>
      </View>
      {offer ? (
        <>
          <Text style={styles.message}>{t(offer.message)}</Text>
          {availability.truncated ? (
            <Text style={styles.small}>{t('repairTruncated', { n: availability.picks.filter((p) => p.kind === 'questions').length })}</Text>
          ) : null}
          <Text style={styles.small}>{t('repairDisclosure')}</Text>
          <Button title={t(offer.action)} icon={offer.icon} onPress={start} loading={running} />
        </>
      ) : null}
      {availability.canRevert ? (
        <Button title={t('repairRevert')} variant="secondary" icon="arrow-undo-outline" onPress={confirmRevert} disabled={running} />
      ) : null}
      {offer ? <Text style={styles.footnote}>{t('repairFootnote')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.accentSoft, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.accentBorder, padding: space.lg, gap: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flexShrink: 1, fontSize: font.body, fontWeight: '700', color: colors.accent },
  message: { fontSize: font.body, lineHeight: 22, color: colors.text },
  small: { fontSize: font.small, color: colors.muted },
  footnote: { fontSize: font.small - 1, lineHeight: 17, color: colors.faint },
});

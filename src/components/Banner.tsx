import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, radius, space } from '../theme/tokens';
import { IconButton } from './Button';

/** Thin dismissible warning strip. */
export function Banner({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.banner}>
      <Ionicons name="alert-circle-outline" size={20} color={colors.warn} />
      <Text style={styles.text}>{text}</Text>
      <IconButton name="close" label={t('dismiss')} color={colors.warn} onPress={onDismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg, marginTop: space.sm, paddingLeft: space.md, borderRadius: radius.md, backgroundColor: colors.warnSoft },
  text: { flex: 1, fontSize: font.small, color: colors.warn, paddingVertical: space.sm },
});

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LOCALES } from '../i18n';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, layout, radius } from '../theme/tokens';

/** Compact `TR | EN` switch. */
export function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n();
  return (
    <View style={styles.pill} accessibilityLabel={t('language')}>
      {LOCALES.map((code) => {
        const active = code === locale;
        return (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => setLocale(code)}
            style={[styles.segment, active && styles.active]}
          >
            <Text style={[styles.text, active && styles.activeText]}>{code === 'tr' ? 'TR' : 'EN'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', padding: 3, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  segment: { minWidth: layout.minTouch - 8, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: 10 },
  active: { backgroundColor: colors.ink },
  text: { fontSize: font.small, fontWeight: '700', color: colors.muted },
  activeText: { color: colors.onInk },
});

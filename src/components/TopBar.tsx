import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, font, layout, space } from '../theme/tokens';
import { IconButton } from './Button';

export function TopBar({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <View style={styles.bar}>
      {onBack ? <IconButton name="chevron-back" label="Back" onPress={onBack} /> : null}
      <View style={styles.titles}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: layout.minTouch + space.md, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, gap: space.xs },
  titles: { flex: 1, paddingLeft: space.sm },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: font.small, color: colors.muted },
  right: { flexDirection: 'row', alignItems: 'center' },
});

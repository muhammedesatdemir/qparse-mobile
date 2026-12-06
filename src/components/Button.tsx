import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { pressedFeel } from './pressed';
import { colors, font, layout, radius, space } from '../theme/tokens';

export type IconName = ComponentProps<typeof Ionicons>['name'];
type Variant = 'primary' | 'secondary' | 'danger';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  /** Share a row evenly with sibling buttons. */
  flex?: boolean;
}

const palette: Record<Variant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.ink, fg: colors.onInk, border: colors.ink },
  secondary: { bg: colors.card, fg: colors.ink, border: colors.border },
  danger: { bg: colors.wrongSoft, fg: colors.wrong, border: colors.wrongSoft },
};

export function Button({ title, onPress, variant = 'primary', icon, disabled, loading, flex }: ButtonProps) {
  const { bg, fg, border } = palette[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.base, { backgroundColor: bg, borderColor: border }, flex && styles.flex, (disabled || loading) && styles.disabled, pressed && pressedFeel]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text style={[styles.title, { color: fg }]} numberOfLines={2}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ name, onPress, label, color = colors.text, disabled }: { name: IconName; onPress: () => void; label: string; color?: string; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} hitSlop={4} style={({ pressed }) => [styles.icon, disabled && styles.disabled, pressed && styles.iconPressed]}>
      <Ionicons name={name} size={24} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  flex: { flex: 1 },
  disabled: { opacity: 0.45 },
  title: { fontSize: font.body, fontWeight: '600', flexShrink: 1, textAlign: 'center' },
  iconPressed: { opacity: 0.55 },
  icon: { width: layout.minTouch, height: layout.minTouch, alignItems: 'center', justifyContent: 'center' },
});

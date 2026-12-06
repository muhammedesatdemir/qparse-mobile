import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, layout, radius, space } from '../theme/tokens';
import type { IconName } from './Button';

export interface SheetAction {
  label: string;
  icon: IconName;
  onPress: () => void;
  destructive?: boolean;
}

interface ActionSheetProps {
  visible: boolean;
  title?: string;
  actions: SheetAction[];
  onClose: () => void;
}

/** Plain bottom sheet built on the native `Modal`. Closes itself before running the chosen action. */
export function ActionSheet({ visible, title, actions, onClose }: ActionSheetProps) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          {title ? <Text style={styles.title} numberOfLines={2}>{title}</Text> : null}
          {actions.map((action) => {
            const color = action.destructive ? colors.wrong : colors.text;
            return (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                style={styles.row}
                onPress={() => {
                  onClose();
                  action.onPress();
                }}
              >
                <Ionicons name={action.icon} size={22} color={color} />
                <Text style={[styles.label, { color }]}>{action.label}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" style={[styles.row, styles.cancel]} onPress={onClose}>
            <Text style={[styles.label, styles.cancelText]}>{t('cancel')}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.45)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: layout.maxWidth,
    alignSelf: 'center',
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: space.lg,
    paddingHorizontal: space.lg,
    gap: space.xs,
  },
  title: { fontSize: font.small, fontWeight: '700', color: colors.muted, paddingBottom: space.sm },
  row: { minHeight: layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.sm, borderRadius: radius.md },
  label: { fontSize: font.body, fontWeight: '600' },
  cancel: { justifyContent: 'center', marginTop: space.xs, backgroundColor: colors.tint },
  cancelText: { color: colors.muted },
});

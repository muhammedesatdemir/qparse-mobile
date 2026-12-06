import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { QuestionStatus } from '../quiz/status';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, layout, radius, space } from '../theme/tokens';

interface NavigatorItem {
  number: number;
  status: QuestionStatus;
}

const tone: Record<QuestionStatus, { bg: string; fg: string; border: string }> = {
  blank: { bg: colors.card, fg: colors.muted, border: colors.border },
  answered: { bg: colors.tint, fg: colors.ink, border: colors.ink },
  correct: { bg: colors.correctSoft, fg: colors.correct, border: colors.correct },
  wrong: { bg: colors.wrongSoft, fg: colors.wrong, border: colors.wrong },
  cancelled: { bg: colors.warnSoft, fg: colors.warn, border: colors.warn },
};

interface QuestionNavigatorProps {
  visible: boolean;
  items: NavigatorItem[];
  current: number;
  onPick: (index: number) => void;
  onClose: () => void;
}

/** Grid of all questions, colored by status, for jumping to any question. */
export function QuestionNavigator({ visible, items, current, onPick, onClose }: QuestionNavigatorProps) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          <Text style={styles.title}>{t('jumpToQuestion')}</Text>
          <ScrollView contentContainerStyle={styles.grid}>
            {items.map((item, index) => {
              const { bg, fg, border } = tone[item.status];
              return (
                <Pressable
                  key={item.number}
                  accessibilityLabel={t('questionNumber', { n: item.number })}
                  onPress={() => {
                    onPick(index);
                    onClose();
                  }}
                  style={[styles.cell, { backgroundColor: bg, borderColor: border }, index === current && styles.current]}
                >
                  <Text style={[styles.cellText, { color: fg }]}>{item.number}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.45)', justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', maxHeight: '70%', backgroundColor: colors.canvas, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, gap: space.md },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: { width: layout.minTouch, height: layout.minTouch, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  current: { borderWidth: 3, borderColor: colors.accent },
  cellText: { fontWeight: '700', fontSize: font.body },
});

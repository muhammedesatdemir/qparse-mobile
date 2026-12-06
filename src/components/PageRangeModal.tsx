import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import { chunkSpans, defaultSpan, parseSpan } from '../pdf/pageRange';
import type { PageSpan } from '../pdf/pageRange';
import { colors, font, layout, radius, space } from '../theme/tokens';
import { Button } from './Button';
import { pressedFeel } from './pressed';

interface PageRangeModalProps {
  /** Page count of the scanned PDF, or `null` while the dialog is closed. */
  pageCount: number | null;
  onConfirm: (span: PageSpan) => void;
  onCancel: () => void;
}

/** Asks which pages of a scanned PDF to read with the on-device OCR. */
export function PageRangeModal({ pageCount, onConfirm, onCancel }: PageRangeModalProps) {
  return (
    <Modal visible={pageCount !== null} transparent animationType="fade" onRequestClose={onCancel}>
      {pageCount !== null ? <RangeForm key={pageCount} pageCount={pageCount} onConfirm={onConfirm} onCancel={onCancel} /> : null}
    </Modal>
  );
}

function RangeForm({ pageCount, onConfirm, onCancel }: { pageCount: number; onConfirm: (span: PageSpan) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const initial = defaultSpan(pageCount);
  const [start, setStart] = useState(String(initial.start));
  const [end, setEnd] = useState(String(initial.end));
  const [custom, setCustom] = useState(false);
  const span = parseSpan(start, end, pageCount);
  const chips = chunkSpans(pageCount);

  const pick = (next: PageSpan) => {
    setStart(String(next.start));
    setEnd(String(next.end));
  };
  const isActive = (candidate: PageSpan) => span?.start === candidate.start && span.end === candidate.end;
  const all = { start: 1, end: pageCount };

  return (
    <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.card} keyboardShouldPersistTaps="handled" bounces={false}>
        <Text style={styles.title}>{t('ocrTitle')}</Text>
        <Text style={styles.message}>{t('ocrNotice', { n: pageCount })}</Text>
        <Text style={styles.hint}>{t('ocrHint')}</Text>

        {chips.length > 0 ? (
          <View style={styles.chips}>
            {[...chips, all].map((chip) => (
              <Pressable
                key={`${chip.start}-${chip.end}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive(chip) }}
                onPress={() => pick(chip)}
                style={({ pressed }) => [styles.chip, isActive(chip) && styles.chipOn, pressed && pressedFeel]}
              >
                <Text style={[styles.chipText, isActive(chip) && styles.chipTextOn]}>
                  {chip === all ? t('ocrAllPages') : `${chip.start}–${chip.end}`}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {custom ? (
          <>
            <View style={styles.inputs}>
              <PageInput label={t('ocrFrom')} value={start} onChange={setStart} />
              <PageInput label={t('ocrTo')} value={end} onChange={setEnd} />
            </View>
            {span ? null : <Text style={styles.invalid}>{t('ocrRangeInvalid', { n: pageCount })}</Text>}
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setCustom(true)} style={styles.customLink}>
            <Text style={styles.customText}>{t('ocrCustomRange')}</Text>
          </Pressable>
        )}

        <View style={styles.actions}>
          <Button title={t('cancel')} variant="secondary" flex onPress={onCancel} />
          <Button title={t('ocrScan')} flex disabled={!span} onPress={() => span && onConfirm(span)} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function PageInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={(text) => onChange(text.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={5}
        selectTextOnFocus
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.5)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  scroll: { width: '100%', maxWidth: 420, maxHeight: '92%', flexGrow: 0 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: space.xl, gap: space.md },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text, textAlign: 'center' },
  message: { fontSize: font.body, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  hint: { fontSize: font.small, lineHeight: 18, color: colors.faint, textAlign: 'center' },
  customLink: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  customText: { fontSize: font.small, fontWeight: '600', color: colors.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: font.body, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.accent },
  inputs: { flexDirection: 'row', gap: space.md },
  field: { flex: 1, gap: space.xs },
  label: { fontSize: font.small, fontWeight: '600', color: colors.muted },
  input: { minHeight: layout.minTouch, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: space.md, fontSize: font.body, color: colors.text, textAlign: 'center', backgroundColor: colors.card },
  invalid: { fontSize: font.small, color: colors.wrong, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: space.md, marginTop: space.sm },
});

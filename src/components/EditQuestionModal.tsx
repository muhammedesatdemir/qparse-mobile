import { useState } from 'react';
import { unexpectedErrorMessage } from '../i18n/errorMessage';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OptionLabel, ParsedOption } from '../core/parser/types';
import { getDatabase, updateQuestion } from '../storage';
import type { StoredQuestion } from '../storage';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, layout, radius, space } from '../theme/tokens';
import { useDialog } from './AppDialog';
import { Button, IconButton } from './Button';
import { RepairStrip } from './RepairStrip';

interface EditQuestionModalProps {
  question: StoredQuestion | null;
  onClose: () => void;
  /** Called after the change is stored, so the screen can reload. */
  onSaved: () => void;
  /** Present only while the deck can still be repaired: offers fixing everything at once. */
  onRepair?: () => void;
  /** A turn was already used: the strip speaks of the remaining pages. */
  repairContinues?: boolean;
}

/** Quick fix for parser mistakes: text, options, correct option, solution, cancelled flag. */
export function EditQuestionModal({ question, onClose, onSaved, onRepair, repairContinues }: EditQuestionModalProps) {
  return (
    <Modal visible={question !== null} animationType="slide" onRequestClose={onClose}>
      {question ? <EditForm key={question.id} question={question} onClose={onClose} onSaved={onSaved} onRepair={onRepair} repairContinues={repairContinues} /> : null}
    </Modal>
  );
}

function EditForm({ question, onClose, onSaved, onRepair, repairContinues }: EditQuestionModalProps & { question: StoredQuestion }) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const dialog = useDialog();
  const [text, setText] = useState(question.text);
  const [options, setOptions] = useState<ParsedOption[]>(question.options);
  const [correct, setCorrect] = useState<OptionLabel | null>(question.correctOption);
  const [explanation, setExplanation] = useState(question.explanation ?? '');
  const [cancelled, setCancelled] = useState(question.isCancelled);
  const [saving, setSaving] = useState(false);

  const setOptionText = (label: OptionLabel, value: string) =>
    setOptions((current) => current.map((option) => (option.label === label ? { ...option, text: value } : option)));

  const save = async () => {
    setSaving(true);
    try {
      await updateQuestion(await getDatabase(), question.id, {
        text: text.trim(),
        options: options.map((option) => ({ ...option, text: option.text.trim() })),
        correctOption: correct,
        explanation: explanation.trim() === '' ? null : explanation.trim(),
        isCancelled: cancelled,
      });
      onSaved();
      onClose();
    } catch (error) {
      dialog.error(t('couldNotSaveQuestion'), unexpectedErrorMessage(error, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <IconButton name="close" label={t('close')} onPress={onClose} />
        <Text style={styles.title}>{t('editTitle', { n: question.number })}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {onRepair ? (
          <RepairStrip
            text={t(repairContinues ? 'repairEditContinue' : 'repairEditStrip')}
            onPress={() => {
              onClose();
              onRepair();
            }}
          />
        ) : null}
        <Field label={t('fieldQuestion')}>
          <TextInput style={[styles.input, styles.multiline]} value={text} onChangeText={setText} multiline />
        </Field>
        {options.map((option) => (
          <Field key={option.label} label={t('fieldOption', { label: option.label })}>
            <TextInput style={styles.input} value={option.text} onChangeText={(value) => setOptionText(option.label, value)} multiline />
          </Field>
        ))}
        <Field label={t('fieldCorrect')}>
          <View style={styles.chips}>
            {[...options.map((option) => option.label), null].map((label) => (
              <Pressable key={label ?? 'none'} onPress={() => setCorrect(label)} style={[styles.chip, correct === label && styles.chipOn]}>
                <Text style={[styles.chipText, correct === label && styles.chipTextOn]}>{label ?? t('none')}</Text>
              </Pressable>
            ))}
          </View>
        </Field>
        <Field label={t('fieldSolution')}>
          <TextInput style={[styles.input, styles.multiline]} value={explanation} onChangeText={setExplanation} multiline />
        </Field>
        <View style={styles.switchRow}>
          <Text style={styles.label}>{t('cancelledSwitch')}</Text>
          <Switch value={cancelled} onValueChange={setCancelled} trackColor={{ true: colors.ink }} />
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Button title={t("cancel")} variant="secondary" onPress={onClose} flex />
        <Button title={t("save")} onPress={save} loading={saving} flex />
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  content: { padding: space.lg, paddingBottom: space.xl * 3, gap: space.lg },
  field: { gap: space.xs },
  label: { fontSize: font.small, fontWeight: '600', color: colors.muted },
  input: {
    minHeight: layout.minTouch,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: font.body,
    color: colors.text,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { minWidth: layout.minTouch, minHeight: layout.minTouch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.onInk },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: layout.minTouch },
  footer: { flexDirection: 'row', gap: space.md, paddingTop: space.md, paddingHorizontal: space.lg, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});

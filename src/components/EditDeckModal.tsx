import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { unexpectedErrorMessage } from '../i18n/errorMessage';
import { useI18n } from '../i18n/LocaleProvider';
import { MAX_CATEGORY_LENGTH, categoryKey, cleanCategory, cleanText } from '../library/categories';
import { getDatabase, updateDeck } from '../storage';
import type { Deck } from '../storage';
import { colors, font, layout, radius, space } from '../theme/tokens';
import { useDialog } from './AppDialog';
import { Button, IconButton } from './Button';
import { Chip } from './Chip';

const MAX_TITLE_INPUT = 120;

interface EditDeckModalProps {
  deck: Deck | null;
  /** Courses already in use, offered as one-tap choices. */
  categories: string[];
  onClose: () => void;
  /** Called after the change is stored, so the screen can reload. */
  onSaved: () => void;
}

/** Renames a deck and picks, creates or removes its course. */
export function EditDeckModal({ deck, categories, onClose, onSaved }: EditDeckModalProps) {
  return (
    <Modal visible={deck !== null} animationType="slide" onRequestClose={onClose}>
      {deck ? <EditForm key={deck.id} deck={deck} categories={categories} onClose={onClose} onSaved={onSaved} /> : null}
    </Modal>
  );
}

function EditForm({ deck, categories, onClose, onSaved }: EditDeckModalProps & { deck: Deck }) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const dialog = useDialog();
  const [title, setTitle] = useState(deck.title);
  // A typed new course wins over the tapped chip; tapping a chip clears the typed one.
  const [picked, setPicked] = useState(deck.category);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const course = cleanCategory(draft) ?? picked;
  const courseKey = course === null ? null : categoryKey(course);
  const nameMissing = cleanText(title) === '';

  const pick = (name: string | null) => {
    setPicked(name);
    setDraft('');
  };

  const save = async () => {
    setSaving(true);
    try {
      await updateDeck(await getDatabase(), deck.id, { title, category: course });
      onSaved();
      onClose();
    } catch (error) {
      dialog.error(t('couldNotSaveDeck'), unexpectedErrorMessage(error, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <IconButton name="close" label={t('close')} onPress={onClose} />
        <Text style={styles.title}>{t('editDeck')}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.field}>
          <Text style={styles.label}>{t('deckName')}</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            accessibilityLabel={t('deckName')}
            // Never cut a longer name that came with the PDF.
            maxLength={Math.max(MAX_TITLE_INPUT, deck.title.length)}
            multiline
            submitBehavior="blurAndSubmit"
          />
          {nameMissing ? <Text style={styles.hint}>{t('deckNameRequired')}</Text> : null}
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>{t('course')}</Text>
          <View style={styles.chips}>
            <Chip label={t('none')} selected={course === null} onPress={() => pick(null)} />
            {categories.map((name) => (
              <Chip key={name} label={name} selected={categoryKey(name) === courseKey} onPress={() => pick(name)} />
            ))}
          </View>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={t('courseNew')}
            placeholderTextColor={colors.faint}
            accessibilityLabel={t('courseNew')}
            maxLength={MAX_CATEGORY_LENGTH}
          />
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Button title={t('cancel')} variant="secondary" onPress={onClose} flex />
        <Button title={t('save')} onPress={save} loading={saving} disabled={nameMissing} flex />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm },
  title: { flexShrink: 1, fontSize: font.heading, fontWeight: '700', color: colors.text },
  content: { padding: space.lg, gap: space.xl },
  field: { gap: space.sm },
  label: { fontSize: font.small, fontWeight: '600', color: colors.muted },
  hint: { fontSize: font.small, color: colors.wrong },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { flexDirection: 'row', gap: space.md, paddingTop: space.md, paddingHorizontal: space.lg, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});

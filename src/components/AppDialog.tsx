import { Ionicons } from '@expo/vector-icons';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import { colors, font, space } from '../theme/tokens';
import { Button } from './Button';
import type { IconName } from './Button';

export type DialogKind = 'error' | 'warning' | 'info' | 'destructive';

export interface DialogAction {
  label: string;
  tone?: 'primary' | 'secondary' | 'danger';
  onPress?: () => void;
}

export interface DialogOptions {
  kind: DialogKind;
  title: string;
  message?: string;
  /** Defaults to a single translated "OK". */
  actions?: DialogAction[];
  /** Closed with the Android back button instead of an action. */
  onDismiss?: () => void;
}

const looks: Record<DialogKind, { icon: IconName; fg: string; bg: string }> = {
  error: { icon: 'alert-circle', fg: colors.wrong, bg: colors.wrongSoft },
  warning: { icon: 'warning', fg: colors.warn, bg: colors.warnSoft },
  info: { icon: 'information-circle', fg: colors.accent, bg: colors.accentSoft },
  destructive: { icon: 'trash', fg: colors.wrong, bg: colors.wrongSoft },
};

interface DialogApi {
  show: (options: DialogOptions) => void;
  /** Shortcut for an error with a single OK button. */
  error: (title: string, message?: string) => void;
}

const DialogContext = createContext<DialogApi | null>(null);

/** Hosts the single app-wide dialog. Replaces the native `Alert.alert`. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [options, setOptions] = useState<DialogOptions | null>(null);

  const show = useCallback((next: DialogOptions) => setOptions(next), []);
  const error = useCallback((title: string, message?: string) => setOptions({ kind: 'error', title, message }), []);
  const api = useMemo<DialogApi>(() => ({ show, error }), [show, error]);

  const actions = options?.actions ?? [{ label: t('ok'), tone: 'primary' as const }];
  const close = () => setOptions(null);
  const dismiss = () => {
    close();
    options?.onDismiss?.();
  };
  const look = looks[options?.kind ?? 'info'];
  const { width, fontScale } = useWindowDimensions();
  // Side by side only when both labels have room: narrow screens and large system fonts stack them.
  const stacked = actions.length > 2 || (actions.length === 2 && (width < 380 || fontScale > 1.15));

  return (
    <DialogContext.Provider value={api}>
      {children}
      <Modal visible={options !== null} transparent animationType="fade" onRequestClose={dismiss}>
        <View style={styles.backdrop}>
          <View style={styles.card} accessibilityViewIsModal>
            <View style={[styles.iconCircle, { backgroundColor: look.bg }]}>
              <Ionicons name={look.icon} size={30} color={look.fg} />
            </View>
            <Text style={styles.title}>{options?.title}</Text>
            {options?.message ? (
              <ScrollView style={styles.messageBox} bounces={false}>
                <Text style={styles.message}>{options.message}</Text>
              </ScrollView>
            ) : null}
            <View style={stacked ? styles.column : styles.row}>
              {actions.map((action) => (
                <Button
                  key={action.label}
                  title={action.label}
                  variant={action.tone ?? 'secondary'}
                  flex={!stacked}
                  onPress={() => {
                    close();
                    action.onPress?.();
                  }}
                />
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogApi {
  const value = useContext(DialogContext);
  if (!value) throw new Error('useDialog must be used inside DialogProvider.');
  return value;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.5)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: { width: '100%', maxWidth: 400, maxHeight: '100%', backgroundColor: '#FFFFFF', borderRadius: 20, padding: space.xl, alignItems: 'center', gap: space.md },
  iconCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text, textAlign: 'center' },
  messageBox: { maxHeight: 240, alignSelf: 'stretch', flexGrow: 0, flexShrink: 1 },
  message: { fontSize: font.body, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  row: { flexDirection: 'row', gap: space.md, alignSelf: 'stretch', marginTop: space.sm },
  column: { gap: space.sm, alignSelf: 'stretch', marginTop: space.sm },
});

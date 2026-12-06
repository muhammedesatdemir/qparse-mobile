import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { getDatabase } from '../storage/database';
import { getSetting, setSetting } from '../storage/settings';
import { isLocale, pluralKey, resolveLocale, translate } from './index';
import type { Locale, PluralBase, Translate } from './index';

interface I18n {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Translate;
  /** `plural('questions', 3)` -> "3 questions". */
  plural: (base: PluralBase, count: number) => string;
}

const I18nContext = createContext<I18n | null>(null);

const deviceLocale = (): Locale => resolveLocale(getLocales()[0]?.languageTag);

/** Provides the active language: the saved choice, else the device language (Turkish or English). */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale | null>(null);

  useEffect(() => {
    getDatabase()
      .then((db) => getSetting(db, 'locale'))
      .then((saved) => setLocaleState(isLocale(saved) ? saved : deviceLocale()))
      .catch(() => setLocaleState(deviceLocale()));
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    getDatabase()
      .then((db) => setSetting(db, 'locale', next))
      .catch(() => undefined); // the choice still applies for this session
  }, []);

  const value = useMemo<I18n | null>(() => {
    if (!locale) return null;
    const t: Translate = (key, params) => translate(locale, key, params);
    return { locale, setLocale, t, plural: (base, count) => t(pluralKey(base, count), { n: count }) };
  }, [locale, setLocale]);

  if (!value) return null; // the saved language loads in a few milliseconds; avoids a flash of the wrong one
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside LocaleProvider.');
  return value;
}

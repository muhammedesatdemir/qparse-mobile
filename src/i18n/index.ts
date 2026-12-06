import { en } from './en';
import type { Dictionary, MessageKey } from './en';
import { tr } from './tr';

export type { MessageKey } from './en';
export type Locale = 'tr' | 'en';

export const LOCALES: readonly Locale[] = ['tr', 'en'];
export const dictionaries: Record<Locale, Dictionary> = { en, tr };

/** Keys that have `...One` / `...Other` plural variants (`questionsOne` -> `questions`). */
export type PluralBase = MessageKey extends infer K ? (K extends `${infer B}One` ? B : never) : never;

export type Params = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: Params) => string;

/** `tr`, `tr-TR`, `tr_TR` map to Turkish; every other (or missing) tag maps to English. */
export function resolveLocale(tag: string | null | undefined): Locale {
  return tag && /^tr(?:[-_]|$)/i.test(tag) ? 'tr' : 'en';
}

export function isLocale(value: string | null): value is Locale {
  return value === 'tr' || value === 'en';
}

/** Looks a message up and fills `{name}` placeholders. */
export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  const template = dictionaries[locale][key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Picks the singular or plural variant. Turkish defines both identically, so it never changes. */
export function pluralKey(base: PluralBase, count: number): MessageKey {
  return `${base}${count === 1 ? 'One' : 'Other'}` as MessageKey;
}

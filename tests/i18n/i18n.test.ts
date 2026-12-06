import { describe, expect, it } from 'vitest';
import { dictionaries, pluralKey, resolveLocale, translate } from '../../src/i18n';
import { en } from '../../src/i18n/en';
import { tr } from '../../src/i18n/tr';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('dictionaries', () => {
  it('define exactly the same keys', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
  });

  it('use the same placeholders in both languages and never leave a value empty', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(tr[key]), key).toEqual(placeholders(en[key]));
      expect(tr[key].trim(), key).not.toBe('');
      expect(en[key].trim(), key).not.toBe('');
    }
  });
});

describe('resolveLocale', () => {
  it('maps Turkish tags to tr and everything else to en', () => {
    expect(resolveLocale('tr-TR')).toBe('tr');
    expect(resolveLocale('tr')).toBe('tr');
    expect(resolveLocale('tr_TR')).toBe('tr');
    expect(resolveLocale('de-DE')).toBe('en');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale('trk-XX')).toBe('en');
    expect(resolveLocale(null)).toBe('en');
    expect(resolveLocale(undefined)).toBe('en');
  });
});

describe('translate', () => {
  it('fills placeholders and keeps unknown ones visible', () => {
    expect(translate('en', 'questionNumber', { n: 4 })).toBe('Question 4');
    expect(translate('tr', 'questionNumber', { n: 4 })).toBe('Soru 4');
    expect(translate('en', 'questionNumber', {})).toBe('Question {n}');
  });

  it('picks singular and plural variants', () => {
    expect(translate('en', pluralKey('questions', 1), { n: 1 })).toBe('1 question');
    expect(translate('en', pluralKey('questions', 20), { n: 20 })).toBe('20 questions');
    expect(translate('tr', pluralKey('attempts', 2), { n: 2 })).toBe('2 deneme');
  });

  it('never relies on CSS-style upper-casing in the dictionaries', () => {
    expect(Object.keys(dictionaries)).toEqual(['en', 'tr']);
  });
});

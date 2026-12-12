import { describe, expect, it } from 'vitest';
import {
  MAX_CATEGORY_LENGTH,
  UNASSIGNED,
  categoryKey,
  cleanCategory,
  filterOptions,
  keepFilter,
  listCategories,
  matchesFilter,
} from '../../src/library/categories';

describe('cleanCategory', () => {
  it('trims, single-spaces and limits the length', () => {
    expect(cleanCategory('  Sample \n  Course ')).toBe('Sample Course');
    expect(cleanCategory('x'.repeat(80))).toHaveLength(MAX_CATEGORY_LENGTH);
  });

  it('turns an empty name into no course', () => {
    expect(cleanCategory('   ')).toBeNull();
    expect(cleanCategory(null)).toBeNull();
  });
});

describe('categoryKey', () => {
  it('matches the Turkish and English i variants', () => {
    const keys = ['İNGİLİZCE', 'ingilizce', 'INGILIZCE', 'ıngılızce'].map(categoryKey);
    expect(new Set(keys).size).toBe(1);
    expect(categoryKey('ÇÖZÜM')).toBe(categoryKey('çözüm'));
    expect(categoryKey('Tarih')).not.toBe(categoryKey('Fizik'));
  });
});

describe('library filter', () => {
  const categories = ['Tarih', null, 'fizik', 'TARİH', 'Çizim'];

  it('lists each course once, sorted the Turkish way', () => {
    expect(listCategories(categories)).toEqual(['Çizim', 'fizik', 'Tarih']);
  });

  it('offers no chips while no deck has a course', () => {
    expect(filterOptions([])).toEqual([]);
    expect(filterOptions([null, null])).toEqual([]);
  });

  it('offers "all", every course and "no course" only when some deck lacks one', () => {
    expect(filterOptions(categories).map((o) => o.value)).toEqual([null, 'çizim', 'fizik', 'tarih', UNASSIGNED]);
    expect(filterOptions(['Tarih']).map((o) => o.value)).toEqual([null, 'tarih']);
  });

  it('matches decks by course', () => {
    const shown = (filter: string | null) => categories.filter((c) => matchesFilter(c, filter));
    expect(shown(null)).toHaveLength(categories.length);
    expect(shown('tarih')).toEqual(['Tarih', 'TARİH']);
    expect(shown(UNASSIGNED)).toEqual([null]);
  });

  it('falls back to "all" once the selected chip is gone', () => {
    const options = filterOptions(['Tarih']);
    expect(keepFilter('tarih', options)).toBe('tarih');
    expect(keepFilter('fizik', options)).toBeNull();
    expect(keepFilter(UNASSIGNED, options)).toBeNull();
    expect(keepFilter('tarih', filterOptions([]))).toBeNull();
  });
});

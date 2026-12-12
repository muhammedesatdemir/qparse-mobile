/** Course names of decks: cleaning, matching and the library filter. Pure functions. */
export const MAX_CATEGORY_LENGTH = 30;

/** `null` shows every deck, `UNASSIGNED` the decks without a course, anything else one course key. */
export type CategoryFilter = string | null;
export const UNASSIGNED = '';

export interface FilterOption {
  value: CategoryFilter;
  /** The course name; `null` for "all" and "no course", which the UI translates. */
  name: string | null;
}

/** Trimmed and single-spaced. */
export function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function cleanCategory(value: string | null): string | null {
  const name = cleanText(value ?? '').slice(0, MAX_CATEGORY_LENGTH).trim();
  return name === '' ? null : name;
}

/** Equal keys mean the same course. Turkish and English `i` variants match, whatever the device locale. */
export function categoryKey(name: string): string {
  return name.normalize('NFC').replace(/[İIı]/g, 'i').toLowerCase();
}

/** Each course once, in the first spelling seen, sorted by name. */
export function listCategories(categories: (string | null)[]): string[] {
  const names = new Map<string, string>();
  for (const name of categories) {
    if (name !== null && !names.has(categoryKey(name))) names.set(categoryKey(name), name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'tr'));
}

/** The filter chips of the library; none at all until some deck has a course. */
export function filterOptions(categories: (string | null)[]): FilterOption[] {
  const names = listCategories(categories);
  if (names.length === 0) return [];
  const options: FilterOption[] = [{ value: null, name: null }, ...names.map((name) => ({ value: categoryKey(name), name }))];
  if (categories.includes(null)) options.push({ value: UNASSIGNED, name: null });
  return options;
}

/** Falls back to "all" once the selected chip is gone. */
export function keepFilter(filter: CategoryFilter, options: FilterOption[]): CategoryFilter {
  return options.some((option) => option.value === filter) ? filter : null;
}

export function matchesFilter(category: string | null, filter: CategoryFilter): boolean {
  return filter === null || (category === null ? UNASSIGNED : categoryKey(category)) === filter;
}

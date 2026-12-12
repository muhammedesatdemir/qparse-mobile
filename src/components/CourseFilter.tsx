import { ScrollView, StyleSheet } from 'react-native';
import { useI18n } from '../i18n/LocaleProvider';
import { UNASSIGNED } from '../library/categories';
import type { CategoryFilter, FilterOption } from '../library/categories';
import { space } from '../theme/tokens';
import { Chip } from './Chip';

interface CourseFilterProps {
  options: FilterOption[];
  selected: CategoryFilter;
  onSelect: (value: CategoryFilter) => void;
}

/** Horizontal course chips above the library. Renders nothing while no deck has a course. */
export function CourseFilter({ options, selected, onSelect }: CourseFilterProps) {
  const { t } = useI18n();
  if (options.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar} contentContainerStyle={styles.chips}>
      {options.map(({ value, name }) => (
        <Chip
          // A leading space never occurs in a course key, so a course called "all" cannot collide.
          key={value ?? ' all'}
          label={name ?? t(value === UNASSIGNED ? 'courseUnassigned' : 'courseAll')}
          selected={value === selected}
          onPress={() => onSelect(value)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // A ScrollView stretches by default; this one is only as tall as its chips.
  bar: { flexGrow: 0, flexShrink: 0 },
  chips: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.xs },
});

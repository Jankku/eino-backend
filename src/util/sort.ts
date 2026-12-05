/* oxlint-disable security/detect-object-injection */
import { DateTime } from 'luxon';
import type { SortOrder } from './zodschema.ts';
import { z } from 'zod';

const isDate = (value: unknown): value is Date =>
  value instanceof Date && !Number.isNaN(value.getTime());

const isString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && !Number.isNaN(value);

const collator = new Intl.Collator('en');

const compareNumbersAscending = (a: number, b: number) => (a < b ? -1 : a > b ? 1 : 0);

// Types are ranked so the order stays total even if a key holds values of mixed types.
// Null, empty strings, NaN and invalid dates are missing values.
type SortKey = { rank: 0 | 1; value: number } | { rank: 2; value: string };

const toSortKey = (value: unknown): SortKey | undefined => {
  if (isDate(value)) return { rank: 0, value: value.getTime() };
  if (isNumber(value)) return { rank: 1, value };
  if (isString(value)) return { rank: 2, value };
  return undefined;
};

const compareSortKeys = (a: SortKey, b: SortKey): number => {
  if (a.rank === 2 && b.rank === 2) return collator.compare(a.value, b.value);
  if (a.rank !== 2 && b.rank !== 2 && a.rank === b.rank) {
    return compareNumbersAscending(a.value, b.value);
  }
  return compareNumbersAscending(a.rank, b.rank);
};

const compareValues = (a: unknown, b: unknown, order: SortOrder): number => {
  const aKey = toSortKey(a);
  const bKey = toSortKey(b);
  // Missing values sort last in either order, like NULLS LAST in the paginated queries.
  if (!aKey || !bKey) return Number(!aKey) - Number(!bKey);

  const result = compareSortKeys(aKey, bKey);
  return order === 'ascending' ? result : -result;
};

const compareItems = ({
  a,
  b,
  sort,
  order,
}: {
  a: Record<string, unknown>;
  b: Record<string, unknown>;
  sort: string;
  order: SortOrder;
}) => compareValues(a[sort], b[sort], order);

export const itemSorter = (options: Parameters<typeof compareItems>[0]) => {
  const result = compareItems(options);
  return result !== 0 || options.sort === 'title'
    ? result
    : compareItems({ ...options, sort: 'title', order: 'ascending' });
};

const operatorSchema = z.enum(['=', '>', '<']);

export const filterDescription =
  "key:operator:value, e.g. 'score:>:5', 'title:=:1984', 'start_date:>:2025-01-01', " +
  "'created_on:<:2026-01-01T12:30:00Z'. Text fields support equality; numbers and dates " +
  'support =, >, <. Date-only values compare calendar days; ISO timestamps compare instants.';

const dateValue = (value: unknown): number | undefined => {
  if (isDate(value)) return value.getTime();
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10)) ||
    (value.length > 10 && value[10] !== 'T')
  )
    return undefined;
  const date = DateTime.fromISO(value, { zone: 'utc' });
  return date.isValid ? date.toMillis() : undefined;
};

export const parseFilter = ({
  input,
  filterableKeySchema,
  stringKeySchema,
  numberKeySchema,
  dateKeySchema,
}: {
  input: string;
  filterableKeySchema: z.ZodType;
  stringKeySchema: z.ZodType;
  numberKeySchema: z.ZodType;
  dateKeySchema: z.ZodType;
}): [] | [string, z.infer<typeof operatorSchema>, string] => {
  // Input format: <key>:<operator>:<value>
  // Split only the separators: titles and ISO timestamps can contain colons.
  const firstSeparator = input.indexOf(':');
  const secondSeparator = input.indexOf(':', firstSeparator + 1);
  if (firstSeparator === -1 || secondSeparator === -1) return [];

  const key = input.slice(0, firstSeparator);
  const parsedOperator = operatorSchema.safeParse(input.slice(firstSeparator + 1, secondSeparator));
  const value = input.slice(secondSeparator + 1);

  if (
    !filterableKeySchema.safeParse(key).success ||
    !parsedOperator.success ||
    value.trim().length === 0
  ) {
    return [];
  }

  const operator = parsedOperator.data;

  if (stringKeySchema.safeParse(key).success) {
    if (operator !== '=') return [];
  } else if (numberKeySchema.safeParse(key).success) {
    if (!Number.isFinite(Number(value))) return [];
  } else if (dateKeySchema.safeParse(key).success) {
    if (dateValue(value) === undefined) return [];
  } else {
    return [];
  }

  return [key, operator, value];
};

const compareNumbers = (actual: number, expected: number, operator: string): boolean => {
  switch (operator) {
    case '=': {
      return actual === expected;
    }
    case '>': {
      return actual > expected;
    }
    case '<': {
      return actual < expected;
    }
    default: {
      return false;
    }
  }
};

const itemNumberFilter = (item: Record<string, unknown>, filter: string[]) => {
  const [key, operator, value] = filter;
  const actual = item[key];
  const expected = Number(value);
  return (
    isNumber(actual) && Number.isFinite(expected) && compareNumbers(actual, expected, operator)
  );
};

const itemDateFilter = (item: Record<string, unknown>, filter: string[]) => {
  const [key, operator, value] = filter;
  const actualValue = item[key];
  // Date-only filters compare calendar days, including PostgreSQL DATE values
  // returned as local-midnight Dates. Timestamp filters compare exact instants.
  const actualDate = isDate(actualValue)
    ? DateTime.fromJSDate(actualValue)
    : typeof actualValue === 'string'
      ? DateTime.fromISO(actualValue)
      : undefined;
  const actual = dateValue(value.length === 10 ? actualDate?.toISODate() : actualValue);
  const expected = dateValue(value);
  return (
    actual !== undefined && expected !== undefined && compareNumbers(actual, expected, operator)
  );
};

const itemStringFilter = (item: Record<string, unknown>, filter: string[]) => {
  const [key, operator, value] = filter;
  return operator === '=' && item[key] === value;
};

export const getItemFilter = ({
  key,
  stringSchema,
  numberSchema,
  dateSchema,
}: {
  key: string | undefined;
  stringSchema: z.ZodType;
  numberSchema: z.ZodType;
  dateSchema: z.ZodType;
}) => {
  if (numberSchema.safeParse(key).success) return itemNumberFilter;
  if (dateSchema.safeParse(key).success) return itemDateFilter;
  if (stringSchema.safeParse(key).success) return itemStringFilter;
  return () => false;
};

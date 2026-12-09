import { DateTime } from 'luxon';
import { z } from 'zod';

const isDate = (value: unknown): value is Date =>
  value instanceof Date && !Number.isNaN(value.getTime());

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

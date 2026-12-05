/* oxlint-disable security/detect-object-injection -- Tests index items by generated sort keys. */
/* oxlint-disable unicorn/no-null -- Database rows hold NULL for missing values. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import * as fc from 'fast-check';
import { DateTime } from 'luxon';
import type { z } from 'zod';
import {
  bookDateKeySchema,
  bookNumberKeySchema,
  bookSortSchema,
  bookStringKeySchema,
} from '../src/db/model/book.ts';
import {
  movieDateKeySchema,
  movieNumberKeySchema,
  movieSortSchema,
  movieStringKeySchema,
} from '../src/db/model/movie.ts';
import { getItemFilter, itemSorter } from '../src/util/sort.ts';
import type { SortOrder } from '../src/util/zodschema.ts';

type Item = Record<string, unknown>;

// A small alphabet makes equal and case-variant strings likely.
const text = fc.oneof(
  fc.string({ unit: fc.constantFrom('a', 'A', 'b', 'é', ' ', ':'), maxLength: 3 }),
  fc.string(),
);
const missing = fc.constantFrom(undefined, null, '', Number.NaN, new Date(Number.NaN));
const date = fc.date({
  min: new Date('1000-01-01T00:00:00Z'),
  // Leaves room for time zones: a local date must keep a four-digit year.
  max: new Date('9999-12-30T00:00:00Z'),
  noInvalidDate: true,
});

const item: fc.Arbitrary<Item> = fc.record({
  title: fc.oneof(text, missing),
  author: fc.oneof(text, missing),
  score: fc.oneof(fc.integer({ min: 0, max: 10 }), fc.double(), missing),
  start_date: fc.oneof(date, missing),
  // Not a real column: keeps the order total even for values of mixed types.
  mixed: fc.oneof(text, fc.double(), date, missing),
});
const sort = fc.constantFrom('title', 'author', 'score', 'start_date', 'mixed');
const order = fc.constantFrom<SortOrder>('ascending', 'descending');

const compare = (sort: string, order: SortOrder) => (a: Item, b: Item) =>
  itemSorter({ a, b, sort, order });

// Adding 0 turns -0 into 0.
const sign = (value: number) => Math.sign(value) + 0;

const isMissing = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === '' ||
  Number.isNaN(value) ||
  (value instanceof Date && Number.isNaN(value.getTime()));

describe('itemSorter', () => {
  test('orders every pair consistently', () => {
    fc.assert(
      fc.property(item, item, sort, order, (a, b, sort, order) => {
        const cmp = compare(sort, order);
        assert.equal(sign(cmp(a, a)), 0);
        assert.equal(sign(cmp(a, b)), -sign(cmp(b, a)) + 0);
      }),
    );
  });

  test('is transitive', () => {
    fc.assert(
      fc.property(item, item, item, sort, order, (a, b, c, sort, order) => {
        const cmp = compare(sort, order);
        fc.pre(cmp(a, b) <= 0 && cmp(b, c) <= 0);
        assert.ok(cmp(a, c) <= 0);
      }),
      { numRuns: 2000 },
    );
  });

  test('sorts every input order completely', () => {
    fc.assert(
      fc.property(
        fc
          .array(item, { maxLength: 20 })
          .chain((items) =>
            fc.tuple(fc.constant(items), fc.shuffledSubarray(items, { minLength: items.length })),
          ),
        sort,
        order,
        ([items, shuffled], sort, order) => {
          const cmp = compare(sort, order);
          for (const input of [items, shuffled]) {
            const sorted = input.toSorted(cmp);
            for (let i = 0; i < sorted.length; i++) {
              for (let j = i + 1; j < sorted.length; j++) {
                assert.ok(cmp(sorted[i], sorted[j]) <= 0);
              }
            }
          }
        },
      ),
    );
  });

  test('puts missing values last in either order', () => {
    fc.assert(
      fc.property(fc.array(item, { maxLength: 20 }), sort, order, (items, sort, order) => {
        const sorted = items.toSorted(compare(sort, order));
        const firstMissing = sorted.findIndex((item) => isMissing(item[sort]));
        if (firstMissing === -1) return;
        assert.ok(sorted.slice(firstMissing).every((item) => isMissing(item[sort])));
      }),
    );
  });

  test('reverses the order of present values when descending', () => {
    fc.assert(
      fc.property(item, item, sort, (a, other, sort) => {
        // Same title, so the title fallback for equal values can't decide the order.
        const b = { ...a, [sort]: other[sort] };
        fc.pre(!isMissing(a[sort]) && !isMissing(b[sort]));
        const ascending = compare(sort, 'ascending')(a, b);
        const descending = compare(sort, 'descending')(a, b);
        assert.equal(sign(descending), -sign(ascending) + 0);
      }),
    );
  });

  test('regression: empty strings no longer form a cycle', () => {
    const x = { author: 'a', title: 'z' };
    const y = { author: '', title: 'm' };
    const z = { author: 'b', title: 'a' };
    for (const input of [
      [x, y, z],
      [z, y, x],
      [y, x, z],
    ]) {
      const titles = input.toSorted(compare('author', 'ascending')).map(({ title }) => title);
      assert.deepEqual(titles, ['z', 'a', 'm']);
    }
  });
});

const lists = [
  {
    name: 'books',
    sortSchema: bookSortSchema,
    stringSchema: bookStringKeySchema,
    numberSchema: bookNumberKeySchema,
    dateSchema: bookDateKeySchema,
  },
  {
    name: 'movies',
    sortSchema: movieSortSchema,
    stringSchema: movieStringKeySchema,
    numberSchema: movieNumberKeySchema,
    dateSchema: movieDateKeySchema,
  },
];

const operator = fc.constantFrom('=', '>', '<');
const nonBlank = text.filter((value) => value.trim().length > 0);
const finiteNumber = fc.oneof(fc.integer(), fc.double({ noNaN: true, noDefaultInfinity: true }));
const keys = (schema: z.ZodEnum) => fc.constantFrom(...schema.options.map(String));

for (const { name, sortSchema, stringSchema, numberSchema, dateSchema } of lists) {
  const parse = (filter: string) => sortSchema.parse({ filter }).filter;
  const filterFor = (key: string | undefined) =>
    getItemFilter({ key, stringSchema, numberSchema, dateSchema });

  describe(`parseFilter (${name})`, () => {
    test('never throws and returns nothing or a valid filter', () => {
      const knownKeys = [
        ...stringSchema.options,
        ...numberSchema.options,
        ...dateSchema.options,
      ] as string[];
      const input = fc.oneof(
        fc.string(),
        fc
          .tuple(fc.oneof(fc.constantFrom(...knownKeys), fc.string()), fc.string(), fc.string())
          .map((parts) => parts.join(':')),
      );
      fc.assert(
        fc.property(input, (input) => {
          const filter = parse(input);
          assert.ok(filter);
          if (filter.length === 0) return;
          const [key, operator, value] = filter;
          assert.ok(knownKeys.includes(key));
          assert.ok(['=', '>', '<'].includes(operator));
          assert.ok(value.trim().length > 0);
          assert.equal(`${key}:${operator}:${value}`, input);
        }),
      );
    });

    test('keeps colons in text values and accepts only equality', () => {
      fc.assert(
        fc.property(keys(stringSchema), operator, nonBlank, (key, operator, value) => {
          const filter = parse(`${key}:${operator}:${value}`);
          assert.deepEqual(filter, operator === '=' ? [key, operator, value] : []);
        }),
      );
    });

    test('accepts finite numbers', () => {
      fc.assert(
        fc.property(keys(numberSchema), operator, finiteNumber, (key, operator, number) => {
          const value = String(number);
          assert.deepEqual(parse(`${key}:${operator}:${value}`), [key, operator, value]);
        }),
      );
    });

    test('accepts ISO timestamps and calendar dates', () => {
      fc.assert(
        fc.property(
          keys(dateSchema),
          operator,
          date,
          fc.boolean(),
          (key, operator, d, dateOnly) => {
            const value = dateOnly ? d.toISOString().slice(0, 10) : d.toISOString();
            assert.deepEqual(parse(`${key}:${operator}:${value}`), [key, operator, value]);
          },
        ),
      );
    });

    test('number filters compare like the numbers', () => {
      fc.assert(
        fc.property(
          keys(numberSchema),
          operator,
          finiteNumber,
          finiteNumber,
          (key, operator, actual, expected) => {
            const filter = parse(`${key}:${operator}:${expected}`);
            assert.ok(filter?.length === 3);
            const expectedMatch = {
              '=': actual === expected,
              '>': actual > expected,
              '<': actual < expected,
            }[operator];
            assert.equal(filterFor(key)({ [key]: actual }, filter), expectedMatch);
          },
        ),
      );
    });

    test('timestamp filters compare instants', () => {
      fc.assert(
        fc.property(keys(dateSchema), operator, date, date, (key, operator, actual, expected) => {
          const filter = parse(`${key}:${operator}:${expected.toISOString()}`);
          assert.ok(filter?.length === 3);
          const a = actual.getTime();
          const e = expected.getTime();
          const expectedMatch = { '=': a === e, '>': a > e, '<': a < e }[operator];
          assert.equal(filterFor(key)({ [key]: actual }, filter), expectedMatch);
        }),
      );
    });

    test('date filters compare local calendar days', () => {
      fc.assert(
        fc.property(keys(dateSchema), operator, date, date, (key, operator, actual, expected) => {
          const expectedDay = DateTime.fromJSDate(expected).toISODate();
          const filter = parse(`${key}:${operator}:${expectedDay}`);
          assert.ok(filter?.length === 3);
          const actualDay = DateTime.fromJSDate(actual).toISODate() ?? '';
          const expectedMatch = {
            '=': actualDay === expectedDay,
            '>': actualDay > (expectedDay ?? ''),
            '<': actualDay < (expectedDay ?? ''),
          }[operator];
          assert.equal(filterFor(key)({ [key]: actual }, filter), expectedMatch);
        }),
      );
    });

    test('text filters match exact values only', () => {
      fc.assert(
        fc.property(keys(stringSchema), nonBlank, text, (key, expected, actual) => {
          const filter = parse(`${key}:=:${expected}`);
          assert.ok(filter?.length === 3);
          assert.equal(filterFor(key)({ [key]: actual }, filter), actual === expected);
          assert.equal(filterFor(key)({ [key]: expected }, filter), true);
        }),
      );
    });
  });
}

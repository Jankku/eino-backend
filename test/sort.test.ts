import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import * as fc from 'fast-check';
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

// A small alphabet makes equal and case-variant strings likely.
const text = fc.oneof(
  fc.string({ unit: fc.constantFrom('a', 'A', 'b', 'é', ' ', ':'), maxLength: 3 }),
  fc.string(),
);
const date = fc.date({
  min: new Date('1000-01-01T00:00:00Z'),
  // Leaves room for time zones: a local date must keep a four-digit year.
  max: new Date('9999-12-30T00:00:00Z'),
  noInvalidDate: true,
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

  describe(`parseFilter (${name})`, () => {
    test('never throws and returns nothing or a valid filter', async () => {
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
      await fc.assert(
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

    test('keeps colons in text values and accepts only equality', async () => {
      await fc.assert(
        fc.property(keys(stringSchema), operator, nonBlank, (key, operator, value) => {
          const filter = parse(`${key}:${operator}:${value}`);
          assert.deepEqual(filter, operator === '=' ? [key, operator, value] : []);
        }),
      );
    });

    test('accepts finite numbers', async () => {
      await fc.assert(
        fc.property(keys(numberSchema), operator, finiteNumber, (key, operator, number) => {
          const value = String(number);
          assert.deepEqual(parse(`${key}:${operator}:${value}`), [key, operator, value]);
        }),
      );
    });

    test('accepts ISO timestamps and calendar dates', async () => {
      await fc.assert(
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
  });
}

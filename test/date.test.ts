import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { fromDate, parseIsoUtc, toDate } from '../src/util/date.ts';

const parse = (value: string) => parseIsoUtc(value)?.toString();

describe('parseIsoUtc', () => {
  test('reads values without an offset as UTC', () => {
    assert.equal(parse('2026-01-01'), '2026-01-01T00:00:00Z');
    assert.equal(parse('2026-01-01T12:30'), '2026-01-01T12:30:00Z');
    assert.equal(parse('2026-01-01T12:30:15.5'), '2026-01-01T12:30:15.5Z');
  });

  test('applies the offset of values that have one', () => {
    assert.equal(parse('2026-01-01T12:30:00Z'), '2026-01-01T12:30:00Z');
    assert.equal(parse('2026-01-01T12:30:00+02:00'), '2026-01-01T10:30:00Z');
    assert.equal(parse('2026-01-01T00:30-01:00'), '2026-01-01T01:30:00Z');
  });

  test('rejects invalid dates, times and offsets', () => {
    assert.equal(parse('2026-02-30'), undefined);
    assert.equal(parse('2026-01-01T25:00'), undefined);
    assert.equal(parse('2026-01-01T10:00+93:05'), undefined);
    assert.equal(parse('2026-01-01T10:00-74:69'), undefined);
    assert.equal(parse('not a date'), undefined);
  });
});

describe('toDate and fromDate', () => {
  test('convert between Date and Temporal.Instant', () => {
    const date = new Date('2026-12-20T18:30:00.123Z');
    assert.equal(toDate(fromDate(date)).getTime(), date.getTime());
  });
});

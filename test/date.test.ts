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

  test('reads hour 24 as midnight of the next day', () => {
    assert.equal(parse('2026-01-01T24:00:00Z'), '2026-01-02T00:00:00Z');
    assert.equal(parse('2026-12-31T24:00'), '2027-01-01T00:00:00Z');
    assert.equal(parse('2026-01-01T24:00:00.000+02:00'), '2026-01-01T22:00:00Z');
    assert.equal(parse('2026-01-01T24:30'), undefined);
    assert.equal(parse('2026-01-01T24:00:01Z'), undefined);
  });

  test('ignores fraction digits beyond nanoseconds', () => {
    assert.equal(parse('2026-01-01T12:30:15.1234567891Z'), '2026-01-01T12:30:15.123456789Z');
  });

  test('applies a bracketed time zone that has no offset', () => {
    assert.equal(parse('2026-01-01T12:30[Asia/Tokyo]'), '2026-01-01T03:30:00Z');
    assert.equal(parse('2026-01-01T12:30[America/Port-au-Prince]'), '2026-01-01T17:30:00Z');
    assert.equal(parse('2026-01-01T12:30[Not/AZone]'), undefined);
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

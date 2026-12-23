import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { publishedYear } from '../src/services/third-party/googlebooks.ts';

describe('publishedYear', () => {
  test('reads the year of every date format', () => {
    for (const value of ['2004', '2004-03', '2004-03-12', '2004-03-12T00:00:00Z', '2004-W10']) {
      assert.equal(publishedYear(value), 2004);
    }
  });

  test('falls back to the current year', () => {
    for (const value of ['', '199?', 'unknown']) {
      assert.equal(publishedYear(value), Temporal.Now.plainDateISO().year);
    }
  });
});

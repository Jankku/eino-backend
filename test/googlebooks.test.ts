import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { config } from '../src/config.ts';
import {
  fetchGoogleBooksByIsbn,
  fetchGoogleBooksImages,
  publishedYear,
} from '../src/services/third-party/googlebooks.ts';

const respondWith = (body: unknown) =>
  mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json(body)));

const originalKey = config.GOOGLE_BOOKS_API_KEY;

beforeEach(() => {
  config.GOOGLE_BOOKS_API_KEY = 'key';
});

afterEach(() => {
  mock.restoreAll();
  config.GOOGLE_BOOKS_API_KEY = originalKey;
});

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

describe('fetchGoogleBooksImages', () => {
  test('returns https covers and skips books without one', async () => {
    respondWith({
      items: [
        {
          volumeInfo: {
            imageLinks: {
              thumbnail:
                'http://books.google.com/books/content?id=a&zoom=1&edge=curl&source=gbs_api',
            },
          },
        },
        { volumeInfo: {} },
        {},
      ],
    });
    assert.deepEqual(await fetchGoogleBooksImages('google covers'), [
      'https://books.google.com/books/content?id=a&zoom=1&source=gbs_api&fife=w300',
    ]);
  });

  test('returns nothing when no book matches', async () => {
    respondWith({});
    assert.deepEqual(await fetchGoogleBooksImages('google no match'), []);
  });
});

describe('fetchGoogleBooksByIsbn', () => {
  test('returns an https cover', async () => {
    respondWith({
      items: [
        {
          volumeInfo: {
            title: 'Dune',
            authors: ['Frank Herbert'],
            publishedDate: '2005',
            industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780441013593' }],
            pageCount: 548,
            language: 'en',
            imageLinks: { thumbnail: 'http://books.google.com/books/content?id=a&edge=curl' },
          },
        },
      ],
    });
    const [book] = await fetchGoogleBooksByIsbn('9780441013593');
    assert.equal(book.image_url, 'https://books.google.com/books/content?id=a&fife=w300');
  });
});

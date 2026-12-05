/* oxlint-disable unicorn/no-null -- Optional fields missing from an import are stored as SQL NULL. */
import { pgp } from '../db/config.ts';

export const booksCs = new pgp.helpers.ColumnSet(
  [
    'book_id',
    'isbn',
    'title',
    'author',
    'publisher',
    { name: 'image_url', def: null },
    'pages',
    'year',
    { name: 'language_code', def: null },
    'user_id',
  ],
  { table: 'books' },
);

export const booksListCs = new pgp.helpers.ColumnSet(
  ['book_id', 'status', 'score', { name: 'note', def: null }, 'start_date', 'end_date'],
  { table: 'user_book_list' },
);

export const moviesCs = new pgp.helpers.ColumnSet(
  [
    'movie_id',
    'title',
    'studio',
    'director',
    'writer',
    { name: 'image_url', def: null },
    'duration',
    'year',
    'user_id',
  ],
  { table: 'movies' },
);

export const moviesListCs = new pgp.helpers.ColumnSet(
  ['movie_id', 'status', 'score', { name: 'note', def: null }, 'start_date', 'end_date'],
  { table: 'user_movie_list' },
);

// Bumped whenever the export format changes; imports from newer versions are rejected.
export const PROFILE_EXPORT_VERSION = 5;

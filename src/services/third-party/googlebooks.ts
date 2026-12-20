import { z } from 'zod';
import { cachified } from '@epic-web/cachified';
import { bookFormSchema, type BookFormSchema } from '../../db/model/book.ts';
import { languageCodeSchema } from '../../util/zodschema.ts';
import { config } from '../../config.ts';
import { fetchJson } from '../../util/http.ts';
import { cache, getCacheKey } from '../../util/cache.ts';

// A date, year-month or year, such as 2004-03-12, 2004-03 or 2004.
const publishedYear = (value: string): number => {
  try {
    return Temporal.PlainDate.from(value).year;
  } catch {
    try {
      return Temporal.PlainYearMonth.from(value).year;
    } catch {
      return /^\d{4}$/.test(value) ? Number(value) : Temporal.Now.plainDateISO().year;
    }
  }
};

const googleBooksSchema = z.object({
  items: z.array(
    z.object({
      volumeInfo: z.object({
        title: z.string(),
        authors: z.array(z.string()),
        publisher: z.string().optional().default(''),
        publishedDate: z.string().transform((value) => ({ year: publishedYear(value) })),
        industryIdentifiers: z.array(
          z.object({ type: z.enum(['ISBN_10', 'ISBN_13']), identifier: z.string() }),
        ),
        pageCount: z.number(),
        language: languageCodeSchema,
        imageLinks: z.object({ thumbnail: z.string() }).optional(),
      }),
    }),
  ),
});

type GoogleBook = z.infer<typeof googleBooksSchema>['items'][number];

const getIsbn = ({ volumeInfo }: GoogleBook): string => {
  const isbn13 = volumeInfo.industryIdentifiers.find((id) => id.type === 'ISBN_13');
  const isbn10 = volumeInfo.industryIdentifiers.find((id) => id.type === 'ISBN_10');
  return isbn13?.identifier || isbn10?.identifier || '';
};

const googleBookToBook = (book: GoogleBook): BookFormSchema => {
  const { volumeInfo } = book;
  return {
    title: volumeInfo.title,
    author: volumeInfo.authors.join(', '),
    publisher: volumeInfo.publisher,
    isbn: getIsbn(book),
    image_url: volumeInfo.imageLinks?.thumbnail,
    pages: volumeInfo.pageCount,
    year: volumeInfo.publishedDate.year,
    language_code: volumeInfo.language,
  };
};

export const fetchGoogleBooksByIsbn = async (isbn: string): Promise<BookFormSchema[]> => {
  const apiKey = config.GOOGLE_BOOKS_API_KEY;
  if (!apiKey) return [];

  return cachified({
    cache,
    key: getCacheKey('googlebooks-isbn', isbn),
    checkValue: z.array(bookFormSchema),
    async getFreshValue(context) {
      const url = new URL('https://www.googleapis.com/books/v1/volumes');
      url.search = new URLSearchParams({
        key: apiKey,
        q: `isbn:${isbn}`,
        maxResults: '5',
      }).toString();
      const response = await fetchJson(url);
      const validated = googleBooksSchema.safeParse(response);
      if (!validated.success) {
        context.metadata.ttl = -1;
        return [];
      }
      return validated.data.items.map((book) => googleBookToBook(book));
    },
  });
};

import { z } from 'zod';
import {
  coverUrlSchema,
  dateSchema,
  dateStringSchema,
  fixedStringSchema,
  nonnegativeIntegerSchema,
  noteSchema,
  scoreSchema,
  sortOrderSchema,
} from '../../util/zodschema.ts';
import { movieStatusEnum } from './moviestatus.ts';
import { filterDescription, parseFilter } from '../../util/sort.ts';

export const movieSchema = z.object({
  title: fixedStringSchema,
  studio: fixedStringSchema,
  director: fixedStringSchema,
  writer: fixedStringSchema,
  image_url: coverUrlSchema,
  duration: nonnegativeIntegerSchema,
  year: nonnegativeIntegerSchema,
  status: movieStatusEnum,
  note: noteSchema.nullish(),
  score: scoreSchema,
  start_date: dateSchema,
  end_date: dateSchema,
});

export const dbMovieSchema = movieSchema.extend({
  movie_id: fixedStringSchema,
  created_on: dateStringSchema,
});

const movieSortableKeySchema = dbMovieSchema
  .omit({ movie_id: true, image_url: true, note: true })
  .keyof();

export const movieDateKeySchema = movieSortableKeySchema.extract([
  'start_date',
  'end_date',
  'created_on',
]);
export const movieStringKeySchema = movieSortableKeySchema.exclude([
  'duration',
  'year',
  'score',
  'start_date',
  'end_date',
  'created_on',
]);
export const movieNumberKeySchema = movieSortableKeySchema.extract(['duration', 'year', 'score']);

export const movieSortSchema = z.object({
  filter: z
    .string()
    .transform((val) =>
      parseFilter({
        input: val,
        filterableKeySchema: movieSortableKeySchema,
        stringKeySchema: movieStringKeySchema,
        numberKeySchema: movieNumberKeySchema,
        dateKeySchema: movieDateKeySchema,
      }),
    )
    .optional()
    .meta({ description: filterDescription }),
  sort: movieSortableKeySchema.default('title'),
  order: sortOrderSchema,
});

export type Movie = z.infer<typeof movieSchema>;
export type DbMovie = z.infer<typeof dbMovieSchema>;

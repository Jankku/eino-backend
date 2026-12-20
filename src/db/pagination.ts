import type { ITask } from 'pg-promise';
import { pgp } from './config.ts';
import { parseIsoUtc, toDate } from '../util/date.ts';
import type { ListQuery, PaginatedResponse, Pagination } from '../util/pagination.ts';

export const paginationMode = new pgp.txMode.TransactionMode({
  tiLevel: pgp.txMode.isolationLevel.repeatableRead,
  readOnly: true,
});

type ListOptions = {
  query: string;
  values?: unknown[];
  idColumn: string;
  secondarySort?: string;
  listQuery: ListQuery;
  stringKeys?: readonly string[];
  dateKeys?: readonly string[];
};

type PageOptions = ListOptions & { pagination: Pagination };

const dateFilterSql = (column: string, operator: string, value: string): string => {
  if (value.length === 10) {
    return pgp.as.format(`WHERE (${column} AT TIME ZONE $1)::date ${operator} $2::date`, [
      Temporal.Now.timeZoneId(),
      value,
    ]);
  }

  // parseFilter only keeps values that parse.
  const instant = parseIsoUtc(value);
  if (!instant) throw new Error(`Invalid date filter value ${value}`);
  return pgp.as.format(`WHERE date_trunc('milliseconds', ${column}) ${operator} $1::timestamptz`, [
    toDate(instant),
  ]);
};

const filterSql = ({
  listQuery: { filter },
  stringKeys = [],
  dateKeys = [],
}: ListOptions): string => {
  if (!filter) return '';
  const [key, operator, value] = filter;
  // An unparseable filter matches nothing.
  if (!key || !['=', '>', '<'].includes(operator)) return 'WHERE false';

  const column = pgp.as.name(key);
  if (stringKeys.includes(key)) {
    return pgp.as.format(`WHERE ${column}::text COLLATE "C" = $1`, [value]);
  }
  if (dateKeys.includes(key)) {
    return dateFilterSql(column, operator, value);
  }
  return pgp.as.format(`WHERE ${column} ${operator} $1`, [Number(value)]);
};

const sortColumnSql = ({ stringKeys = [], dateKeys = [] }: ListOptions, sort: string): string => {
  const column = pgp.as.name(sort);
  if (stringKeys.includes(sort)) {
    return `NULLIF(${column}::text, '') COLLATE eino_list_en`;
  }
  if (dateKeys.includes(sort)) return `date_trunc('milliseconds', ${column})`;
  return column;
};

const orderBySql = (options: ListOptions): string => {
  const { listQuery, idColumn, secondarySort } = options;
  const direction = listQuery.order === 'descending' ? 'DESC' : 'ASC';
  const secondaryOrder =
    secondarySort && secondarySort !== listQuery.sort
      ? `, ${sortColumnSql(options, secondarySort)} ASC NULLS LAST`
      : '';
  return `ORDER BY ${sortColumnSql(options, listQuery.sort)} ${direction} NULLS LAST${secondaryOrder}, ${pgp.as.name(idColumn)} ASC`;
};

const fromSql = (options: ListOptions): string =>
  `FROM (${pgp.as.format(options.query, options.values)}) AS items ${filterSql(options)}`;

export const getList = <T>(t: ITask<unknown>, options: ListOptions): Promise<T[]> =>
  t.any<T>(`SELECT * ${fromSql(options)} ${orderBySql(options)}`);

export const getPage = async <T>(
  t: ITask<unknown>,
  options: PageOptions,
): Promise<PaginatedResponse<T>> => {
  const { page, pageSize } = options.pagination;
  const filteredSource = fromSql(options);
  const limit = pgp.as.format('LIMIT $1 OFFSET $2', [pageSize, (page - 1) * pageSize]);

  const results = await t.any<T>(`SELECT * ${filteredSource} ${orderBySql(options)} ${limit}`);
  const { total } = await t.one<{ total: number }>(`SELECT COUNT(*) AS total ${filteredSource}`);

  return {
    results,
    pagination: {
      ...options.pagination,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
};

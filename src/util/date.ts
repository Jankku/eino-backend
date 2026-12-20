// Parses an ISO 8601 date or date-time. A value without an offset is in UTC.
export const parseIsoUtc = (value: string): Temporal.Instant | undefined => {
  try {
    return Temporal.Instant.from(value);
  } catch {
    // Instant needs an offset. Parsing a value that has one as a plain date-time would ignore it.
    if (/[zZ+-]/.test(value.slice(10))) return undefined;
  }
  try {
    return Temporal.PlainDateTime.from(value).toZonedDateTime('UTC').toInstant();
  } catch {
    return undefined;
  }
};

export const toDate = (instant: Temporal.Instant): Date => new Date(instant.epochMilliseconds);

export const fromDate = (date: Date): Temporal.Instant =>
  Temporal.Instant.fromEpochMilliseconds(date.getTime());

// Parses an ISO 8601 date or date-time. A value without an offset is in UTC.
export const parseIsoUtc = (input: string): Temporal.Instant | undefined => {
  // Temporal reads at most nine fraction digits.
  const value = input.replace(/([.,]\d{9})\d+/, '$1');
  // Temporal has no hour 24, which ISO 8601 allows for midnight at the end of the day.
  if (/^.{10}T24[:.,0]*(?![:.,\d])/i.test(value)) {
    return parseIsoUtc(value.replace(/T24/i, 'T00'))?.add({ hours: 24 });
  }
  try {
    return Temporal.Instant.from(value);
  } catch {
    // Instant needs an offset or Z.
  }
  try {
    // A zone without an offset, such as 2026-01-01T12:30[Asia/Tokyo].
    if (value.endsWith(']')) return Temporal.ZonedDateTime.from(value).toInstant();
    // Reject a malformed offset, which a plain date-time would ignore.
    if (/[zZ+-]/.test(value.slice(10))) return undefined;
    return Temporal.PlainDateTime.from(value).toZonedDateTime('UTC').toInstant();
  } catch {
    return undefined;
  }
};

export const toDate = (instant: Temporal.Instant): Date => new Date(instant.epochMilliseconds);

export const fromDate = (date: Date): Temporal.Instant =>
  Temporal.Instant.fromEpochMilliseconds(date.getTime());

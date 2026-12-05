import type { Request, Response } from 'express';
import { LRUCache } from 'lru-cache';
import { cspReportSchema, type CspViolation } from '../routes/csp/schema.ts';
import { Logger } from '../util/logger.ts';

const REQUESTS_PER_MINUTE = 30;
const REPEAT_WINDOW_MS = 60 * 60_000;

const requestCounts = new LRUCache<string, number>({
  max: 10_000,
  ttl: 60_000,
  noUpdateTTL: true,
});

// The first sighting of a violation is logged at once; repeats within the window are
// counted and logged as one summary when the entry expires.
const seenViolations = new LRUCache<
  string,
  { violation: Omit<CspViolation, 'documentHost'>; count: number }
>({
  max: 1000,
  ttl: REPEAT_WINDOW_MS,
  noUpdateTTL: true,
  ttlAutopurge: true,
  dispose: ({ violation, count }, _key, reason) => {
    if (count > 1 && (reason === 'expire' || reason === 'evict')) {
      Logger.warn('CSP violation repeated', { ...violation, count });
    }
  },
});

const isRateLimited = (req: Request) => {
  const key = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  const count = (requestCounts.get(key) ?? 0) + 1;
  requestCounts.set(key, count);
  return count > REQUESTS_PER_MINUTE;
};

const recordViolation = (req: Request, { documentHost, ...violation }: CspViolation) => {
  // Reports for pages on other hosts come from someone else's policy or a forged request.
  if (documentHost !== req.hostname) return;

  const key = JSON.stringify([
    violation.directive,
    violation.blockedUrl,
    violation.documentUrl,
    violation.sourceFile,
    violation.disposition,
  ]);

  const seen = seenViolations.get(key);
  if (seen) {
    seen.count++;
    return;
  }
  seenViolations.set(key, { violation, count: 1 });
  Logger.warn('CSP violation', violation);
};

// Always 204: the sender is a browser that ignores the response, or someone probing.
export const receiveCspReport = (req: Request, res: Response) => {
  res.status(204).end();
  if (isRateLimited(req)) return;

  const result = cspReportSchema.safeParse(req.body);
  if (!result.success) return;
  for (const violation of result.data) recordViolation(req, violation);
};

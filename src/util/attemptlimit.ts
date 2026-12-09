import { LRUCache } from 'lru-cache';
import { SecurityErrorWithStatus } from './errorhandler.ts';
import type { SecurityOperation } from './securityaudit.ts';

type AttemptKind = 'two_factor' | 'email_verification' | 'password_reset';

const maxFailures = 5;
const windowMs = 15 * 60_000;

const failureTimes = new LRUCache<string, number[]>({ max: 10_000, ttl: windowMs });

const recentFailures = (key: string, now: number) =>
  (failureTimes.get(key) ?? []).filter((failedAt) => failedAt > now - windowMs);

/**
Throws a 429 error after too many incorrect codes, even if this attempt's code is correct.
Must run synchronously right before the code is checked, so concurrent requests can't both pass.
*/
export const assertAttemptAllowed = (
  kind: AttemptKind,
  id: string,
  error: { name: string; operation: SecurityOperation; targetUserId?: string },
) => {
  const now = Date.now();
  const failures = recentFailures(`${kind}:${id}`, now);
  if (failures.length < maxFailures) return;

  const retryAfter = Math.ceil((failures[failures.length - maxFailures] + windowMs - now) / 1000);
  throw new SecurityErrorWithStatus(
    429,
    error.name,
    `Too many incorrect codes. Try again in ${retryAfter} seconds`,
    { operation: error.operation, reason: 'rate_limited', targetUserId: error.targetUserId },
  );
};

export const recordFailedAttempt = (kind: AttemptKind, id: string) => {
  const key = `${kind}:${id}`;
  const now = Date.now();
  failureTimes.set(key, [...recentFailures(key, now), now].slice(-maxFailures));
};

export const clearFailedAttempts = (kind: AttemptKind, id: string) => {
  failureTimes.delete(`${kind}:${id}`);
};

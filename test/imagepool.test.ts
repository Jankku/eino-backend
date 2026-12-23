import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { ErrorWithStatus } from '../src/util/errorhandler.ts';
import { closeImagePool, renderShareImage } from '../src/util/imagepool.ts';

const input = { username: 'user', bookTitles: ['Book'], movieTitles: [] };

describe('image pool', () => {
  after(closeImagePool);

  test('renders a share image without an unreadable profile picture', async () => {
    const image = await renderShareImage({ ...input, profilePicture: Buffer.from('broken') });
    assert.deepEqual(image, await renderShareImage(input));
  });

  test('answers 503 when the queue is full', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => renderShareImage(input)),
    );
    const rejected = results.filter((result) => result.status === 'rejected');
    assert.equal(rejected.length, 1);
    assert.ok(rejected[0]?.reason instanceof ErrorWithStatus);
    assert.equal(rejected[0].reason.status, 503);
  });
});

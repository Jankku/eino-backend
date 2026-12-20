import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { config } from '../src/config.ts';
import { sendEmail } from '../src/util/email.ts';

const template = { subject: 'Subject', text: 'Body', category: 'confirm_email' } as const;
const original = { ...config };

// Replaces fetch with a mock that records the request and answers with `response`.
const mockFetch = (response: () => Promise<Response>) => {
  const requests: { url: Parameters<typeof fetch>[0]; init?: RequestInit }[] = [];
  mock.method(globalThis, 'fetch', (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
    requests.push({ url, init });
    return response();
  });
  return requests;
};

describe('sendEmail', () => {
  beforeEach(() => {
    Object.assign(config, {
      isProduction: false,
      EMAIL_SENDER: 'eino@example.com',
      EMAIL_MAILTRAP_TOKEN: 'test-token',
      EMAIL_MAILTRAP_TEST_INBOX_ID: 123,
    });
  });

  afterEach(() => {
    Object.assign(config, original);
    mock.restoreAll();
  });

  test('posts the mail to the Mailtrap sandbox inbox outside production', async () => {
    const requests = mockFetch(() =>
      Promise.resolve(Response.json({ success: true, message_ids: ['1'] })),
    );

    assert.deepEqual(await sendEmail({ recipient: 'user@example.com', template }), {
      success: true,
    });
    assert.equal(requests.length, 1);
    const [{ url, init }] = requests;
    assert.equal(url, 'https://sandbox.api.mailtrap.io/api/send/123');
    assert.equal(init?.method, 'POST');
    assert.deepEqual(init.headers, {
      authorization: 'Bearer test-token',
      'content-type': 'application/json',
    });
    const body = init.body;
    assert.ok(typeof body === 'string');
    assert.deepEqual(JSON.parse(body), {
      ...template,
      from: { name: 'Eino', email: 'eino@example.com' },
      to: [{ email: 'user@example.com' }],
    });
  });

  test('posts to the sending API in production', async () => {
    config.isProduction = true;
    const requests = mockFetch(() => Promise.resolve(Response.json({ success: true })));
    await sendEmail({ recipient: 'user@example.com', template });
    assert.equal(requests[0]?.url, 'https://send.api.mailtrap.io/api/send');
  });

  test('fails on an error response', async () => {
    mockFetch(() => Promise.resolve(Response.json({ errors: ['Unauthorized'] }, { status: 401 })));
    assert.deepEqual(await sendEmail({ recipient: 'user@example.com', template }), {
      success: false,
    });
  });

  test('fails when the request fails', async () => {
    mockFetch(() => Promise.reject(new TypeError('fetch failed')));
    assert.deepEqual(await sendEmail({ recipient: 'user@example.com', template }), {
      success: false,
    });
  });

  test("doesn't send outside production without a test inbox", async () => {
    config.EMAIL_MAILTRAP_TEST_INBOX_ID = undefined;
    const requests = mockFetch(() => Promise.resolve(new Response()));
    assert.deepEqual(await sendEmail({ recipient: 'user@example.com', template }), {
      success: false,
    });
    assert.equal(requests.length, 0);
  });
});

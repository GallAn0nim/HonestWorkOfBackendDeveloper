import { describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { failureText } from './failureText';

describe('failureText', () => {
  it.each([
    ['a timeout', new DOMException('timed out', 'TimeoutError'), '✕ API UNREACHABLE'],
    ['a dead API behind the proxy', new ApiError(502, null), '✕ API UNREACHABLE'],
    ['an ended session', new ApiError(401, null), '✕ SIGNED OUT: SIGN IN AGAIN'],
    ['a rate limit', new ApiError(429, null), '✕ TOO MANY REQUESTS: WAIT A MINUTE'],
    [
      'a limit the API explains',
      new ApiError(429, { detail: 'Too many races are running.' }),
      'Too many races are running.',
    ],
    ['a missing queue', new ApiError(404, { detail: 'This queue has expired.' }), 'This queue has expired.'],
    [
      'a rejected request',
      new ApiError(400, { errors: { race: ['Too many races are running.'] } }),
      'Too many races are running.',
    ],
    ['a crash in the API', new ApiError(500, null), '✕ API ERROR 500'],
    ['a malformed answer', new Error('Bad step from API'), '✕ ERROR'],
    ['a bug in the page', new TypeError('undefined is not a function'), '✕ ERROR'],
  ])('names %s', (_, error, text) => {
    expect(failureText(error)).toBe(text);
  });

  it('names a refused connection', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    const error = await api('/api/anything', AbortSignal.timeout(1000)).catch((reason: unknown) => reason);
    vi.unstubAllGlobals();
    expect(failureText(error)).toBe('✕ API UNREACHABLE');
  });
});

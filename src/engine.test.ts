import { describe, expect, it, vi } from 'vitest';
import { advance, api, ApiError, failureText, STEP_BUDGET } from './engine';

describe('advance (playback step)', () => {
  it('stops a never-ending algorithm at the budget', () => {
    const forever = (function* () {
      for (;;) {
        yield 'step';
      }
    })();
    const state = { steps: 0 };
    let outcome = advance(forever, () => {}, state);

    for (let call = 0; outcome === 'step' && call < STEP_BUDGET + 10; call++) {
      outcome = advance(forever, () => {}, state);
    }

    expect(outcome).toBe('budget');
    expect(state.steps).toBe(STEP_BUDGET);
  });

  it('applies each operation once, in order, and reports the end', () => {
    const seen: number[] = [];
    const numbers = [1, 2, 3][Symbol.iterator]() as Generator<number>;
    const state = { steps: 0 };
    const results = [1, 2, 3, 4].map(() => advance(numbers, (value) => seen.push(value), state));
    expect(results).toEqual(['step', 'step', 'step', 'done']);
    expect(seen).toEqual([1, 2, 3]);
    expect(state.steps).toBe(3);
  });

  it('lets an algorithm error reach the caller', () => {
    // oxlint-disable-next-line require-yield
    const broken = (function* () {
      throw new Error('boom');
    })();
    expect(() => advance(broken, () => {}, { steps: 0 })).toThrow('boom');
  });
});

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

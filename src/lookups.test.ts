import { describe, expect, it } from 'vitest';
import { itemAt, present } from './lookups';

describe('lookups', () => {
  it('returns values that exist, also 0 and an empty text', () => {
    expect(present(0, 'count')).toBe(0);
    expect(present('', 'name')).toBe('');
    expect(itemAt(['first', 'second'], 1)).toBe('second');
  });

  it('names what is missing', () => {
    expect(() => present(undefined, 'maze')).toThrow('Missing maze');
    expect(() => itemAt(['first'], 1)).toThrow('Missing item 1');
    expect(() => itemAt([null], 0)).toThrow('Missing item 0');
  });
});

import { expect, test } from 'vitest';
import { parseRupees } from './money';
import { equalShares } from './split';

test('rupees are read without floating point error', () => {
  expect(parseRupees('19.99')).toBe(1999);
  expect(parseRupees('1,00,000')).toBe(10_000_000);
  expect(parseRupees('12,50')).toBeNull();
  expect(parseRupees('1.234')).toBeNull();
});

test('equal shares add up', () => {
  expect(equalShares(100, [3, 1, 2]).map((s) => s.share_paise)).toEqual([34, 33, 33]);
});

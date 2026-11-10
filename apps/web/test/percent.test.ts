import { describe, expect, it } from 'vitest';
import { percent } from '../src/viewer/percent.ts';

describe('percent', () => {
  it('rounds to a whole percent', () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(50, 200)).toBe(25);
  });
  it('shows 0 only when empty and 100 only when full', () => {
    expect(percent(0, 50)).toBe(0);
    expect(percent(-3, 50)).toBe(0);
    expect(percent(1, 1000)).toBe(1);
    expect(percent(999, 1000)).toBe(99);
    expect(percent(50, 50)).toBe(100);
    expect(percent(60, 50)).toBe(100);
  });
  it('copes with no maximum', () => {
    expect(percent(5, 0)).toBe(0);
  });
});

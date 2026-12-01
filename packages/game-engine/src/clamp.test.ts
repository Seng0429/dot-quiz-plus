import { clamp } from './clamp';

describe('clamp', () => {
  it('returns the value when it is inside the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it('limits values below the minimum and above the maximum', () => {
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(42, 0, 10)).toBe(10);
  });

  it('rejects an impossible range instead of returning nonsense', () => {
    expect(() => clamp(1, 10, 0)).toThrow(RangeError);
  });
});

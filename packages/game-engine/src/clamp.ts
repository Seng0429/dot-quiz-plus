/** Limit a number to the range [min, max]. Used by scoring to keep elapsed time inside the question window. */
export function clamp(value: number, min: number, max: number): number {
  if (min > max) throw new RangeError(`clamp: min (${min}) is greater than max (${max})`);
  return Math.min(Math.max(value, min), max);
}

// Control characters other than tab (\t) and newline (\n). They have no place in quiz text and can
// confuse terminals, logs and layouts.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Remove control characters and surrounding whitespace. */
export function cleanText(value: string): string {
  return value.replace(CONTROL_CHARS, '').trim();
}

/** Length in characters people see (an emoji counts as 1, not 2). */
export function textLength(value: string): number {
  return Array.from(value).length;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

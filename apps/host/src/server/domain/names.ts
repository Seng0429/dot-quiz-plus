export const NAME_MAX_LENGTH = 20;

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

export type NameCheck = { ok: true; name: string } | { ok: false; message: string };

/** Trims, collapses spaces, removes control characters and checks the length players can see. */
export function checkPlayerName(input: unknown): NameCheck {
  if (typeof input !== 'string') return { ok: false, message: 'Enter a nickname.' };
  const name = input.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim();
  if (name.length === 0) return { ok: false, message: 'Enter a nickname.' };
  if (Array.from(name).length > NAME_MAX_LENGTH) {
    return { ok: false, message: `Nicknames can have up to ${NAME_MAX_LENGTH} characters.` };
  }
  return { ok: true, name };
}

/** Two names that differ only by case count as the same name. */
export function nameKey(name: string): string {
  return name.toLocaleLowerCase();
}

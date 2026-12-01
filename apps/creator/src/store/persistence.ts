import type { Draft } from './draft';
import type { AppStore } from './store';

export const DRAFT_STORAGE_KEY = 'dotquiz.creator.draft';
const STORAGE_VERSION = 1;

/** The little of `localStorage` we use. Tests pass a fake; it can also be missing or blocked in a real browser. */
export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads the draft saved in this browser. Anything unexpected (old format, hand-edited, corrupt) gives null:
 * a lost draft is bad, but a crash on every start-up would be worse.
 */
export function loadDraft(storage: DraftStorage): Draft | null {
  try {
    const raw = storage.getItem(DRAFT_STORAGE_KEY);
    if (raw === null) return null;
    const saved: unknown = JSON.parse(raw);
    if (!isObject(saved) || saved.version !== STORAGE_VERSION || !isObject(saved.draft)) return null;
    const { title, description, questions } = saved.draft;
    if (typeof title !== 'string' || typeof description !== 'string' || !Array.isArray(questions)) return null;
    const cleaned = questions.map((q): Draft['questions'][number] | null => {
      if (!isObject(q) || typeof q.id !== 'string' || typeof q.text !== 'string' || !Array.isArray(q.options)) return null;
      if (!q.options.every((o) => typeof o === 'string') || typeof q.correct !== 'number' || typeof q.time !== 'number') return null;
      return { id: q.id, text: q.text, options: q.options as string[], correct: q.correct, time: q.time };
    });
    if (cleaned.some((q) => q === null)) return null;
    return { title, description, questions: cleaned as Draft['questions'] };
  } catch {
    return null;
  }
}

export function saveDraft(storage: DraftStorage, draft: Draft): boolean {
  try {
    storage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, draft }));
    return true;
  } catch {
    return false; // full or blocked: editing still works, only the autosave is missing
  }
}

export function clearSavedDraft(storage: DraftStorage): void {
  try {
    storage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // nothing to clear
  }
}

/**
 * Saves the draft shortly after every change (waits for a pause in typing). Returns a function that stops it.
 * Call it only AFTER the saved draft has been loaded, or an empty start-up draft would overwrite it.
 */
export function startAutosave(
  store: AppStore,
  storage: DraftStorage,
  { delayMs = 400, onSaved }: { delayMs?: number; onSaved?: (ok: boolean) => void } = {},
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = store.getState().draft;
  const unsubscribe = store.subscribe(() => {
    const current = store.getState().draft;
    if (current === last) return;
    last = current;
    clearTimeout(timer);
    timer = setTimeout(() => {
      // Save first, then report: `onSaved?.(saveDraft(...))` would skip the save when no callback is given.
      const ok = saveDraft(storage, current);
      onSaved?.(ok);
    }, delayMs);
  });
  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}

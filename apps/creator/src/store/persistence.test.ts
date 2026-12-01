import type { Draft } from './draft';
import { DRAFT_STORAGE_KEY, clearSavedDraft, loadDraft, saveDraft, startAutosave, type DraftStorage } from './persistence';
import { draftActions as a } from './draftSlice';
import { makeStore } from './store';

function memoryStorage(initial: Record<string, string> = {}): DraftStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

const draft: Draft = { title: 'T', description: 'D', questions: [{ id: 'a', text: 'Q', options: ['x', 'y'], correct: 1, time: 20 }] };

describe('saving and loading the draft', () => {
  it('gives back what was saved', () => {
    const storage = memoryStorage();

    expect(saveDraft(storage, draft)).toBe(true);

    expect(loadDraft(storage)).toEqual(draft);
  });

  it('returns null when nothing is saved', () => {
    expect(loadDraft(memoryStorage())).toBeNull();
  });

  it.each([
    ['not JSON', '{oops'],
    ['an old format version', JSON.stringify({ version: 0, draft })],
    ['a wrong shape', JSON.stringify({ version: 1, draft: { title: 5 } })],
    ['a broken question', JSON.stringify({ version: 1, draft: { ...draft, questions: [{ id: 'a', text: 5 }] } })],
    ['options that are not text', JSON.stringify({ version: 1, draft: { ...draft, questions: [{ id: 'a', text: 'q', options: [1], correct: 0, time: 5 }] } })],
    ['null', 'null'],
  ])('does not crash on %s, it just starts empty', (_name, raw) => {
    expect(loadDraft(memoryStorage({ [DRAFT_STORAGE_KEY]: raw }))).toBeNull();
  });

  it('survives storage that throws (private mode, quota full)', () => {
    const broken: DraftStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };

    expect(loadDraft(broken)).toBeNull();
    expect(saveDraft(broken, draft)).toBe(false);
    expect(() => clearSavedDraft(broken)).not.toThrow();
  });

  it('clears the saved draft', () => {
    const storage = memoryStorage();
    saveDraft(storage, draft);

    clearSavedDraft(storage);

    expect(loadDraft(storage)).toBeNull();
  });
});

describe('startAutosave', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('saves once after a pause in typing, not on every key', () => {
    const storage = memoryStorage();
    const store = makeStore();
    startAutosave(store, storage, { delayMs: 400 });

    store.dispatch(a.titleChanged('S'));
    store.dispatch(a.titleChanged('Sp'));
    store.dispatch(a.titleChanged('Spa'));
    expect(storage.data[DRAFT_STORAGE_KEY]).toBeUndefined();
    jest.advanceTimersByTime(400);

    expect(loadDraft(storage)?.title).toBe('Spa');
  });

  it('does not save at all when nothing changed (so a start-up cannot overwrite the saved draft)', () => {
    const storage = memoryStorage();
    saveDraft(storage, draft);
    const store = makeStore();
    startAutosave(store, storage);

    jest.advanceTimersByTime(5000);

    expect(loadDraft(storage)).toEqual(draft);
  });

  it('reports whether the save worked', () => {
    const onSaved = jest.fn();
    const store = makeStore();
    startAutosave(store, memoryStorage(), { delayMs: 10, onSaved });

    store.dispatch(a.titleChanged('x'));
    jest.advanceTimersByTime(10);

    expect(onSaved).toHaveBeenCalledWith(true);
  });

  it('stops when told to', () => {
    const storage = memoryStorage();
    const store = makeStore();
    const stop = startAutosave(store, storage, { delayMs: 10 });

    store.dispatch(a.titleChanged('x'));
    stop();
    jest.advanceTimersByTime(100);

    expect(storage.data[DRAFT_STORAGE_KEY]).toBeUndefined();
  });
});

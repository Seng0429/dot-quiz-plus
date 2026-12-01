'use client';

import { useEffect, useState } from 'react';
import { useStore } from 'react-redux';
import { draftActions } from './draftSlice';
import { clearSavedDraft, loadDraft, startAutosave, type DraftStorage } from './persistence';
import type { AppStore } from './store';
import { isBlank } from './draft';

/** localStorage looked up only when used (the first render also runs on the server) and safe when blocked. */
export const browserStorage: DraftStorage = {
  getItem: (key) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
};

export interface PersistenceState {
  /** False until the saved draft has been looked for. */
  ready: boolean;
  restored: boolean;
  saveStatus: 'saved' | 'unsaved' | 'unavailable';
  /** Forget the saved copy (used by "Start over"). */
  forget: () => void;
}

/** Loads the draft saved in this browser once, then keeps saving every change. */
export function useDraftPersistence(storage: DraftStorage = browserStorage): PersistenceState {
  const store = useStore() as AppStore;
  const [ready, setReady] = useState(false);
  const [restored, setRestored] = useState(false);
  const [saveStatus, setSaveStatus] = useState<PersistenceState['saveStatus']>('saved');

  useEffect(() => {
    const saved = loadDraft(storage);
    if (saved && !isBlank(saved)) {
      store.dispatch(draftActions.draftReplaced(saved));
      setRestored(true);
    }
    setReady(true);
    const unsubscribe = store.subscribe(() => setSaveStatus((current) => (current === 'unavailable' ? current : 'unsaved')));
    const stop = startAutosave(store, storage, { onSaved: (ok) => setSaveStatus(ok ? 'saved' : 'unavailable') });
    return () => {
      stop();
      unsubscribe();
    };
  }, [store, storage]);

  return { ready, restored, saveStatus, forget: () => clearSavedDraft(storage) };
}

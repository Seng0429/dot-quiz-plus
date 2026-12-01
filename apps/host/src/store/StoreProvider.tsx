'use client';

import { useRef, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { io } from 'socket.io-client';
import { makeStore, type AppStore } from './store';
import type { SessionStorageLike } from './socketMiddleware';

/** Looks up sessionStorage only when used (the first render also runs on the server, where it does not exist) and survives it being blocked. */
const browserStorage: SessionStorageLike = {
  getItem: (key) => {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => window.sessionStorage.setItem(key, value),
  removeItem: (key) => {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // nothing to remove
    }
  },
};

/** Creates the store once per browser tab, wired to the real socket and to sessionStorage. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<AppStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current = makeStore({
      createSocket: () => {
        const socket = io();
        return { on: (event, listener) => socket.on(event, listener), emit: (event, payload, ack) => socket.emit(event, payload, ack), close: () => socket.close() };
      },
      storage: browserStorage,
    });
  }
  return <Provider store={storeRef.current}>{children}</Provider>;
}

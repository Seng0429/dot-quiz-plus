'use client';

import { useRef, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { io } from 'socket.io-client';
import type { SessionStorageLike } from '@/store/socketMiddleware';
import { makePlayerStore, type PlayerStore } from './store';

/** Looks up sessionStorage only when used (the first render also runs on the server) and survives it being blocked. */
const browserStorage: SessionStorageLike = {
  getItem: (key) => {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => window.sessionStorage.setItem(key, value),
  removeItem: (key) => window.sessionStorage.removeItem(key),
};

export function PlayerStoreProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<PlayerStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current = makePlayerStore({
      createSocket: () => {
        const socket = io();
        return { on: (event, listener) => socket.on(event, listener), emit: (event, payload, ack) => socket.emit(event, payload, ack), close: () => socket.close() };
      },
      storage: browserStorage,
    });
  }
  return <Provider store={storeRef.current}>{children}</Provider>;
}

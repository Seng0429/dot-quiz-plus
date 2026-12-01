import { combineReducers, configureStore } from '@reduxjs/toolkit';
import type { ClientSocket, SessionStorageLike } from '@/store/socketMiddleware';
import { connectionSlice } from './slices/connectionSlice';
import { gameSlice } from './slices/gameSlice';
import { joinSlice } from './slices/joinSlice';
import { sessionSlice } from './slices/sessionSlice';
import { createPlayerSocketMiddleware } from './socketMiddleware';

const rootReducer = combineReducers({
  connection: connectionSlice.reducer,
  session: sessionSlice.reducer,
  game: gameSlice.reducer,
  join: joinSlice.reducer,
});

export interface PlayerStoreDeps {
  createSocket: () => ClientSocket;
  storage: SessionStorageLike;
}

export function makePlayerStore({ createSocket, storage }: PlayerStoreDeps) {
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault().concat(createPlayerSocketMiddleware(createSocket, storage)),
  });
}

export type PlayerStore = ReturnType<typeof makePlayerStore>;
export type PlayerRootState = ReturnType<typeof rootReducer>;
export type PlayerDispatch = PlayerStore['dispatch'];

import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { connectionSlice } from './slices/connectionSlice';
import { gameSlice } from './slices/gameSlice';
import { importSlice } from './slices/importSlice';
import { resultsSlice } from './slices/resultsSlice';
import { sessionSlice } from './slices/sessionSlice';
import { createSocketMiddleware, type ClientSocket, type SessionStorageLike } from './socketMiddleware';

const rootReducer = combineReducers({
  connection: connectionSlice.reducer,
  session: sessionSlice.reducer,
  game: gameSlice.reducer,
  import: importSlice.reducer,
  results: resultsSlice.reducer,
});

export interface StoreDeps {
  createSocket: () => ClientSocket;
  storage: SessionStorageLike;
}

export function makeStore({ createSocket, storage }: StoreDeps) {
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault().concat(createSocketMiddleware(createSocket, storage)),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore['dispatch'];

import { configureStore } from '@reduxjs/toolkit';
import { draftSlice } from './draftSlice';

export function makeStore() {
  return configureStore({ reducer: { draft: draftSlice.reducer } });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];

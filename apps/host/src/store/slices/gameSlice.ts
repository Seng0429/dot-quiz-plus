import { createSlice } from '@reduxjs/toolkit';
import type { HostView } from '@/shared/protocol';
import { commandFailed, sessionEnded, stateReceived } from '../actions';

export interface GameState {
  view: HostView | null;
  /** Browser time when `view` arrived. */
  receivedAt: number;
  /** The last problem with a host command, e.g. "Wait for at least one player to join." */
  error: string | null;
}

const initialState: GameState = { view: null, receivedAt: 0, error: null };

export const gameSlice = createSlice({
  name: 'game',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(stateReceived, (state, action) => {
      state.view = action.payload;
      state.receivedAt = action.meta.receivedAt;
      state.error = null;
    });
    builder.addCase(sessionEnded, () => initialState);
    builder.addCase(commandFailed, (state, action) => {
      state.error = action.payload.message;
    });
  },
});

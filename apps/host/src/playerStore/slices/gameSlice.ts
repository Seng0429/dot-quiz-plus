import { createSlice } from '@reduxjs/toolkit';
import type { PlayerView } from '@/shared/protocol';
import { answerFailed, answerRequested, sessionEnded, stateReceived } from '../actions';

export interface GameState {
  view: PlayerView | null;
  /** Browser time when `view` arrived. */
  receivedAt: number;
  /** The last problem sending an answer, e.g. "Time is up for this question." */
  answerError: string | null;
}

const initialState: GameState = { view: null, receivedAt: 0, answerError: null };

export const gameSlice = createSlice({
  name: 'game',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(stateReceived, (state, action) => {
      state.view = action.payload;
      state.receivedAt = action.meta.receivedAt;
      if (action.payload.phase !== 'question') state.answerError = null;
    });
    builder.addCase(answerRequested, (state) => {
      state.answerError = null;
    });
    builder.addCase(answerFailed, (state, action) => {
      state.answerError = action.payload.message;
    });
    builder.addCase(sessionEnded, () => initialState);
  },
});

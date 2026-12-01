import { createSlice } from '@reduxjs/toolkit';
import { sessionEnded, sessionStarted } from '../actions';

/** The player's secret for the game they joined. Kept per browser tab so a refresh can rejoin. */
export interface SessionState {
  pin: string | null;
  playerToken: string | null;
}

const initialState: SessionState = { pin: null, playerToken: null };

export const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(sessionStarted, (_state, action) => action.payload);
    builder.addCase(sessionEnded, () => initialState);
  },
});

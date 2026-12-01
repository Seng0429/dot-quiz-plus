import { createSlice } from '@reduxjs/toolkit';
import { sessionEnded, sessionStarted } from '../actions';

/** The host's secret for the game they created. Kept per browser tab so a refresh can resume. */
export interface SessionState {
  pin: string | null;
  hostToken: string | null;
}

const initialState: SessionState = { pin: null, hostToken: null };

export const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(sessionStarted, (_state, action) => action.payload);
    builder.addCase(sessionEnded, () => initialState);
  },
});

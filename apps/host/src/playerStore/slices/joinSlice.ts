import { createSlice } from '@reduxjs/toolkit';
import { joinFailed, joinRequested, sessionEnded, sessionStarted } from '../actions';

export interface JoinState {
  status: 'idle' | 'joining' | 'failed';
  /** Why joining failed, or why the player was sent back to the join screen. */
  message: string | null;
}

const initialState: JoinState = { status: 'idle', message: null };

export const joinSlice = createSlice({
  name: 'join',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(joinRequested, () => ({ status: 'joining', message: null }));
    builder.addCase(joinFailed, (_state, action) => ({ status: 'failed', message: action.payload.message }));
    builder.addCase(sessionStarted, () => initialState);
    builder.addCase(sessionEnded, (_state, action) => ({ status: 'idle', message: action.payload.message }));
  },
});

import { createSlice } from '@reduxjs/toolkit';
import type { Problem } from '@dotquiz/contract';
import { importFailed, quizSubmitted, sessionEnded, sessionStarted } from '../actions';

export interface ImportState {
  status: 'idle' | 'creating' | 'failed';
  message: string | null;
  problems: Problem[];
}

const initialState: ImportState = { status: 'idle', message: null, problems: [] };

export const importSlice = createSlice({
  name: 'import',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(quizSubmitted, () => ({ ...initialState, status: 'creating' }));
    builder.addCase(importFailed, (_state, action) => ({ status: 'failed', ...action.payload }));
    builder.addCase(sessionStarted, () => initialState);
    builder.addCase(sessionEnded, () => initialState);
  },
});

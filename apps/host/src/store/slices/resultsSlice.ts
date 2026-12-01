import { createSlice } from '@reduxjs/toolkit';
import type { SessionResult } from '@dotquiz/contract';
import { resultsReceived, sessionEnded } from '../actions';

export interface ResultsState {
  result: SessionResult | null;
}

const initialState: ResultsState = { result: null };

export const resultsSlice = createSlice({
  name: 'results',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(resultsReceived, (_state, action) => ({ result: action.payload }));
    builder.addCase(sessionEnded, () => initialState);
  },
});

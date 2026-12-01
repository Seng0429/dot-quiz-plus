import { createSlice } from '@reduxjs/toolkit';
import { connectionChanged } from '../actions';

export interface ConnectionState {
  status: 'connecting' | 'online' | 'offline';
}

const initialState: ConnectionState = { status: 'connecting' };

export const connectionSlice = createSlice({
  name: 'connection',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(connectionChanged, (state, action) => {
      state.status = action.payload.online ? 'online' : 'offline';
    });
  },
});

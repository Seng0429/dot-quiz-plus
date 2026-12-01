import type { RootState } from './store';

export const selectHostView = (state: RootState) => state.game.view;
/** When the current question or intro runs out, in this browser's clock. Null when nothing is timed. */
export const selectPhaseEndsAt = (state: RootState) => {
  const { view, receivedAt } = state.game;
  return view?.remainingMs == null ? null : receivedAt + view.remainingMs;
};
export const selectConnection = (state: RootState) => state.connection.status;
export const selectImport = (state: RootState) => state.import;
export const selectCommandError = (state: RootState) => state.game.error;
export const selectResult = (state: RootState) => state.results.result;
export const selectPlayersOnline = (state: RootState) => state.game.view?.players.filter((p) => p.connected).length ?? 0;

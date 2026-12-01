import type { PlayerRootState } from './store';

export const selectPlayerView = (state: PlayerRootState) => state.game.view;
export const selectConnection = (state: PlayerRootState) => state.connection.status;
export const selectJoin = (state: PlayerRootState) => state.join;
export const selectAnswerError = (state: PlayerRootState) => state.game.answerError;
/** When the question runs out, in this phone's own clock. Null when nothing is timed. */
export const selectPhaseEndsAt = (state: PlayerRootState) => {
  const { view, receivedAt } = state.game;
  return view?.remainingMs == null ? null : receivedAt + view.remainingMs;
};

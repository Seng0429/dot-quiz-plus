import { createAction } from '@reduxjs/toolkit';
import type { PlayerView } from '@/shared/protocol';

/** Things the player's screen asks for. */
export const connectRequested = createAction('player/connectRequested');
export const joinRequested = createAction<{ pin: string; name: string }>('player/joinRequested');
export const answerRequested = createAction<{ choice: number }>('player/answerRequested');
export const leaveRequested = createAction('player/leaveRequested');

/** Things that happened. */
export const connectionChanged = createAction<{ online: boolean }>('player/connectionChanged');
export const sessionStarted = createAction<{ pin: string; playerToken: string }>('player/sessionStarted');
/** The player is no longer in a game. `message` explains why when it was not their choice. */
export const sessionEnded = createAction<{ message: string | null }>('player/sessionEnded');
/** `receivedAt` is when this phone got the view. Countdowns run from that moment, not from any clock on the server. */
export const stateReceived = createAction('player/stateReceived', (view: PlayerView) => ({ payload: view, meta: { receivedAt: Date.now() } }));
export const joinFailed = createAction<{ message: string }>('player/joinFailed');
export const answerFailed = createAction<{ message: string }>('player/answerFailed');

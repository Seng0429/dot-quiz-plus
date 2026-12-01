import { createAction } from '@reduxjs/toolkit';
import type { Problem, SessionResult } from '@dotquiz/contract';
import type { HostView } from '@/shared/protocol';

/** Things the UI asks for. The socket middleware turns them into socket calls. */
export const connectRequested = createAction('host/connectRequested');
export const quizSubmitted = createAction<{ quiz: unknown }>('host/quizSubmitted');
export const nextRequested = createAction('host/nextRequested');
export const lockRequested = createAction<{ locked: boolean }>('host/lockRequested');
export const kickRequested = createAction<{ playerId: string }>('host/kickRequested');
export const endRequested = createAction('host/endRequested');
export const resultsRequested = createAction('host/resultsRequested');
export const newGameRequested = createAction('host/newGameRequested');

/** Things that happened. The middleware dispatches them when the server answers. */
export const connectionChanged = createAction<{ online: boolean }>('host/connectionChanged');
export const sessionStarted = createAction<{ pin: string; hostToken: string }>('host/sessionStarted');
export const sessionEnded = createAction('host/sessionEnded');
/** `receivedAt` is when this browser got the view. Countdowns run from that moment, not from the server's clock. */
export const stateReceived = createAction('host/stateReceived', (view: HostView) => ({ payload: view, meta: { receivedAt: Date.now() } }));
export const importFailed = createAction<{ message: string; problems: Problem[] }>('host/importFailed');
export const commandFailed = createAction<{ message: string }>('host/commandFailed');
export const resultsReceived = createAction<SessionResult>('host/resultsReceived');

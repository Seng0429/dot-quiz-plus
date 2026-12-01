import type { Middleware } from '@reduxjs/toolkit';
import type { Problem, SessionResult } from '@dotquiz/contract';
import type { HostView } from '@/shared/protocol';
import {
  commandFailed,
  connectRequested,
  connectionChanged,
  endRequested,
  importFailed,
  kickRequested,
  lockRequested,
  newGameRequested,
  nextRequested,
  quizSubmitted,
  resultsReceived,
  resultsRequested,
  sessionEnded,
  sessionStarted,
  stateReceived,
} from './actions';

/** The few things we need from a Socket.IO client. Tests pass a fake. */
export interface ClientSocket {
  on(event: string, listener: (payload?: unknown) => void): unknown;
  emit(event: string, payload: unknown, ack: (reply: unknown) => void): unknown;
  close(): unknown;
}

/** Where the secret for the current game is kept. In the browser: sessionStorage (one tab = one host). */
export interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SESSION_STORAGE_KEY = 'dotquiz.host.session';

interface Reply {
  ok?: boolean;
  message?: string;
  problems?: Problem[];
  pin?: string;
  hostToken?: string;
  view?: HostView;
  result?: SessionResult;
}

function readSaved(storage: SessionStorageLike): { pin: string; hostToken: string } | null {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(SESSION_STORAGE_KEY) ?? 'null');
    if (typeof parsed === 'object' && parsed !== null && 'pin' in parsed && 'hostToken' in parsed) {
      const { pin, hostToken } = parsed as { pin: unknown; hostToken: unknown };
      if (typeof pin === 'string' && typeof hostToken === 'string') return { pin, hostToken };
    }
  } catch {
    // unreadable storage: behave as if nothing was saved
  }
  return null;
}

/**
 * The only place that touches the socket. Components dispatch plain actions;
 * server answers come back as plain actions too.
 */
export function createSocketMiddleware(createSocket: () => ClientSocket, storage: SessionStorageLike): Middleware {
  return (api) => {
    let socket: ClientSocket | null = null;

    const send = (event: string, payload: unknown, onReply: (reply: Reply) => void) => {
      if (!socket) return api.dispatch(commandFailed({ message: 'Not connected yet.' }));
      socket.emit(event, payload, (reply) => onReply((reply ?? {}) as Reply));
    };
    const command = (event: string, payload: unknown = {}) =>
      send(event, payload, (reply) => {
        if (reply.ok === false) api.dispatch(commandFailed({ message: reply.message ?? 'That did not work.' }));
      });

    return (next) => (action) => {
      // Let the reducers see the request first, so a fast answer cannot be overwritten by it.
      const result = next(action);
      if (connectRequested.match(action)) {
        if (socket) return result;
        socket = createSocket();
        socket.on('connect', () => {
          api.dispatch(connectionChanged({ online: true }));
          const saved = readSaved(storage);
          if (!saved) return;
          // After a refresh or a dropped connection: prove we are the host with the saved secret.
          send('host:resume', saved, (reply) => {
            if (reply.ok && reply.view) {
              api.dispatch(sessionStarted(saved));
              api.dispatch(stateReceived(reply.view));
            } else {
              storage.removeItem(SESSION_STORAGE_KEY);
              api.dispatch(sessionEnded());
            }
          });
        });
        socket.on('disconnect', () => api.dispatch(connectionChanged({ online: false })));
        socket.on('state', (view) => api.dispatch(stateReceived(view as HostView)));
      } else if (quizSubmitted.match(action)) {
        send('host:create', { quiz: action.payload.quiz }, (reply) => {
          if (reply.ok && reply.pin && reply.hostToken && reply.view) {
            const session = { pin: reply.pin, hostToken: reply.hostToken };
            try {
              storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
            } catch {
              // storage blocked: the game still works, only a refresh cannot resume
            }
            api.dispatch(sessionStarted(session));
            api.dispatch(stateReceived(reply.view));
          } else {
            api.dispatch(importFailed({ message: reply.message ?? 'The game could not be created.', problems: reply.problems ?? [] }));
          }
        });
      } else if (nextRequested.match(action)) {
        command('host:next');
      } else if (lockRequested.match(action)) {
        command('host:lock', { locked: action.payload.locked });
      } else if (kickRequested.match(action)) {
        command('host:kick', { playerId: action.payload.playerId });
      } else if (endRequested.match(action)) {
        command('host:end');
      } else if (resultsRequested.match(action)) {
        send('host:result', {}, (reply) => {
          if (reply.ok && reply.result) api.dispatch(resultsReceived(reply.result));
          else api.dispatch(commandFailed({ message: reply.message ?? 'The results are not ready yet.' }));
        });
      } else if (newGameRequested.match(action)) {
        storage.removeItem(SESSION_STORAGE_KEY);
        api.dispatch(sessionEnded());
      }
      return result;
    };
  };
}

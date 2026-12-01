import type { Middleware } from '@reduxjs/toolkit';
import type { PlayerView } from '@/shared/protocol';
import type { ClientSocket, SessionStorageLike } from '@/store/socketMiddleware';
import {
  answerFailed,
  answerRequested,
  connectRequested,
  connectionChanged,
  joinFailed,
  joinRequested,
  leaveRequested,
  sessionEnded,
  sessionStarted,
  stateReceived,
} from './actions';

export const PLAYER_SESSION_KEY = 'dotquiz.player.session';

interface Reply {
  ok?: boolean;
  message?: string;
  playerToken?: string;
  view?: PlayerView;
}

function readSaved(storage: SessionStorageLike): { pin: string; playerToken: string } | null {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PLAYER_SESSION_KEY) ?? 'null');
    if (typeof parsed === 'object' && parsed !== null) {
      const { pin, playerToken } = parsed as { pin?: unknown; playerToken?: unknown };
      if (typeof pin === 'string' && typeof playerToken === 'string') return { pin, playerToken };
    }
  } catch {
    // unreadable storage: behave as if nothing was saved
  }
  return null;
}

/** The only place on the player's screen that touches the socket. */
export function createPlayerSocketMiddleware(createSocket: () => ClientSocket, storage: SessionStorageLike): Middleware {
  return (api) => {
    let socket: ClientSocket | null = null;

    const send = (event: string, payload: unknown, onReply: (reply: Reply) => void) => {
      if (!socket) return onReply({ ok: false, message: 'Not connected yet. Try again in a moment.' });
      socket.emit(event, payload, (reply) => onReply((reply ?? {}) as Reply));
    };
    const forget = (message: string | null) => {
      try {
        storage.removeItem(PLAYER_SESSION_KEY);
      } catch {
        // nothing to remove
      }
      api.dispatch(sessionEnded({ message }));
    };

    return (next) => (action) => {
      // Reducers see the request first, so a quick answer cannot be overwritten by it.
      const result = next(action);

      if (connectRequested.match(action)) {
        if (socket) return result;
        socket = createSocket();
        socket.on('connect', () => {
          api.dispatch(connectionChanged({ online: true }));
          const saved = readSaved(storage);
          if (!saved) return;
          // After a refresh, a sleeping phone or a dropped connection: prove who we are with the saved secret.
          send('player:rejoin', saved, (reply) => {
            if (reply.ok && reply.view) {
              api.dispatch(sessionStarted(saved));
              api.dispatch(stateReceived(reply.view));
            } else {
              forget('You are no longer in that game. Join again with the code.');
            }
          });
        });
        socket.on('disconnect', () => api.dispatch(connectionChanged({ online: false })));
        socket.on('state', (view) => api.dispatch(stateReceived(view as PlayerView)));
        socket.on('kicked', () => forget('The host removed you from the game.'));
      } else if (joinRequested.match(action)) {
        send('player:join', action.payload, (reply) => {
          if (reply.ok && reply.playerToken && reply.view) {
            const session = { pin: action.payload.pin, playerToken: reply.playerToken };
            try {
              storage.setItem(PLAYER_SESSION_KEY, JSON.stringify(session));
            } catch {
              // storage blocked: the game still works, only a refresh cannot rejoin
            }
            api.dispatch(sessionStarted(session));
            api.dispatch(stateReceived(reply.view));
          } else {
            api.dispatch(joinFailed({ message: reply.message ?? 'Could not join that game.' }));
          }
        });
      } else if (answerRequested.match(action)) {
        send('player:answer', { choice: action.payload.choice }, (reply) => {
          if (reply.ok === false) api.dispatch(answerFailed({ message: reply.message ?? 'Your answer was not accepted.' }));
        });
      } else if (leaveRequested.match(action)) {
        forget(null);
      }
      return result;
    };
  };
}

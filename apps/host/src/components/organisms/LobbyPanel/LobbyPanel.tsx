import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@dotquiz/ui';
import { Pin } from '../../atoms/Pin';
import { PlayerChip } from '../../molecules/PlayerChip';
import styles from './LobbyPanel.module.scss';

export interface LobbyPanelProps {
  pin: string;
  /** Address players open. The QR code points here. Null until the browser knows its own address. */
  joinUrl: string | null;
  players: { id: string; name: string; connected: boolean }[];
  locked: boolean;
  onStart: () => void;
  onToggleLock: () => void;
  onKick: (playerId: string) => void;
}

export function LobbyPanel({ pin, joinUrl, players, locked, onStart, onToggleLock, onKick }: LobbyPanelProps) {
  return (
    <section className={styles.lobby} aria-labelledby="lobby-title">
      <h2 id="lobby-title" className={styles.title}>
        Join the game
      </h2>
      <div className={styles.join}>
        <div>
          <p className={styles.step}>
            Open <strong>{joinUrl ? joinUrl.replace(/^https?:\/\//, '').replace(/\?.*$/, '') : '…'}</strong>
          </p>
          <p className={styles.step}>and enter the code</p>
          <Pin pin={pin} />
        </div>
        {joinUrl ? (
          <div className={styles.qr}>
            <QRCodeSVG value={joinUrl} size={192} role="img" aria-label="QR code to join this game" />
          </div>
        ) : null}
      </div>

      <h3 className={styles.count}>
        {players.length === 0 ? 'Waiting for players…' : `${players.length} ${players.length === 1 ? 'player' : 'players'}`}
      </h3>
      <ul className={styles.players}>
        {players.map((player) => (
          <PlayerChip key={player.id} name={player.name} connected={player.connected} onKick={() => onKick(player.id)} />
        ))}
      </ul>

      <div className={styles.actions}>
        <Button onClick={onStart} disabled={players.length === 0}>
          Start game
        </Button>
        <Button variant="secondary" onClick={onToggleLock} aria-pressed={locked}>
          {locked ? 'Unlock lobby' : 'Lock lobby'}
        </Button>
      </div>
    </section>
  );
}

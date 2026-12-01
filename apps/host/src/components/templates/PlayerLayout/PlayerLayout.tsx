import type { ReactNode } from 'react';
import styles from './PlayerLayout.module.scss';

export interface PlayerLayoutProps {
  /** Shown in the header once the player is in a game. */
  name?: string;
  score?: number;
  connection: 'connecting' | 'online' | 'offline';
  children: ReactNode;
}

/** Phone-first page frame: a slim header with who you are and your score, then the current screen. */
export function PlayerLayout({ name, score, connection, children }: PlayerLayoutProps) {
  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <p className={styles.name}>{name ?? 'dotQuiz'}</p>
        {score === undefined ? null : <p className={styles.score}>{score} pts</p>}
      </header>
      {connection === 'online' ? null : (
        <p role="status" className={styles.connection}>
          {connection === 'connecting' ? 'Connecting…' : 'Connection lost. Reconnecting…'}
        </p>
      )}
      <main className={styles.main}>{children}</main>
    </div>
  );
}

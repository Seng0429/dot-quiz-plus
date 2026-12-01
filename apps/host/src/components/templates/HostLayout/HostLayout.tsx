import type { ReactNode } from 'react';
import styles from './HostLayout.module.scss';

export interface HostLayoutProps {
  /** Shown next to the app name once a game exists. */
  quizTitle?: string;
  connection: 'connecting' | 'online' | 'offline';
  notice?: string | null;
  children: ReactNode;
}

export function HostLayout({ quizTitle, connection, notice, children }: HostLayoutProps) {
  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <p className={styles.brand}>
          dotQuiz Host{quizTitle ? <span className={styles.quiz}> · {quizTitle}</span> : null}
        </p>
        {connection === 'online' ? null : (
          <p role="status" className={styles.connection}>
            {connection === 'connecting' ? 'Connecting…' : 'Connection lost. Trying to reconnect…'}
          </p>
        )}
      </header>
      {notice ? (
        <p role="alert" className={styles.notice}>
          {notice}
        </p>
      ) : null}
      <main className={styles.main}>{children}</main>
    </div>
  );
}

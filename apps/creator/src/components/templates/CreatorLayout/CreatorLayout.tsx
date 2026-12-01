import type { ReactNode } from 'react';
import styles from './CreatorLayout.module.scss';

export interface CreatorLayoutProps {
  /** Where the game host lives, for the "next step" link. */
  hostUrl: string;
  children: ReactNode;
}

export function CreatorLayout({ hostUrl, children }: CreatorLayoutProps) {
  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <h1 className={styles.brand}>dotQuiz Creator</h1>
        <p className={styles.lead}>Build a quiz and download it as a file. Nothing is uploaded: your quiz stays in this browser until you export it.</p>
      </header>
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <p>
          Next step: open the <a href={hostUrl} target="_blank" rel="noreferrer">game host</a> (opens in a new tab) and import your <code>quiz.json</code> there.
        </p>
      </footer>
    </div>
  );
}

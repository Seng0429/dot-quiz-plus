import { Button } from '@dotquiz/ui';
import type { LeaderboardRow } from '@/shared/protocol';
import { Leaderboard } from '../Leaderboard';
import styles from './FinalPanel.module.scss';

export interface FinalPanelProps {
  quizTitle: string;
  leaderboard: LeaderboardRow[];
  /** False until the server has sent the results file. */
  resultsReady: boolean;
  error?: string | null;
  onDownload: () => void;
  onNewGame: () => void;
}

export function FinalPanel({ quizTitle, leaderboard, resultsReady, error, onDownload, onNewGame }: FinalPanelProps) {
  return (
    <section className={styles.panel} aria-labelledby="final-title">
      <h2 id="final-title" className={styles.title}>
        Game over: {quizTitle}
      </h2>
      <Leaderboard title="Final leaderboard" rows={leaderboard} />
      <p className={styles.note}>The results file has how many players chose each answer and the final leaderboard. It is not kept on the server, so download it now.</p>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button onClick={onDownload} disabled={!resultsReady}>
          Download results
        </Button>
        <Button variant="secondary" onClick={onNewGame}>
          Start a new game
        </Button>
      </div>
    </section>
  );
}

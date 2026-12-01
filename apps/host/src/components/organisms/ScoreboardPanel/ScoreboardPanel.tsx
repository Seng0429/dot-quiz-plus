import { Button } from '@dotquiz/ui';
import type { LeaderboardRow } from '@/shared/protocol';
import { Leaderboard } from '../Leaderboard';
import styles from './ScoreboardPanel.module.scss';

export interface ScoreboardPanelProps {
  questionNumber: number;
  total: number;
  leaderboard: LeaderboardRow[];
  onNext: () => void;
}

/** The standings after a question, shown before the next one starts. */
export function ScoreboardPanel({ questionNumber, total, leaderboard, onNext }: ScoreboardPanelProps) {
  return (
    <div className={styles.panel}>
      <p className={styles.progress}>
        After question {questionNumber} of {total}
      </p>
      <Leaderboard title="Leaderboard" rows={leaderboard} limit={5} />
      <div>
        <Button onClick={onNext}>Next question</Button>
      </div>
    </div>
  );
}

import { Button } from '@dotquiz/ui';
import type { LeaderboardRow } from '@/shared/protocol';
import { Leaderboard } from '../Leaderboard';
import styles from './PlayerFinalPanel.module.scss';

export interface PlayerFinalPanelProps {
  youId: string;
  score: number;
  rank: number | null;
  leaderboard: LeaderboardRow[];
  onLeave: () => void;
}

export function PlayerFinalPanel({ youId, score, rank, leaderboard, onLeave }: PlayerFinalPanelProps) {
  return (
    <section className={styles.panel}>
      <h1 className={styles.title}>Game over</h1>
      <p className={styles.summary}>
        {rank === null ? 'Thanks for playing!' : `You finished #${rank} with ${score} points.`}
      </p>
      <Leaderboard title="Final leaderboard" rows={leaderboard} youId={youId} />
      <Button onClick={onLeave}>Join another game</Button>
    </section>
  );
}

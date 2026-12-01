import type { LeaderboardRow as Row } from '@/shared/protocol';
import { StatusDot } from '../../atoms/StatusDot';
import styles from './LeaderboardRow.module.scss';

export interface LeaderboardRowProps {
  row: Row;
  /** Marks the row that belongs to the person looking at the screen. */
  isYou?: boolean;
}

function changeText(change: number | null): string | null {
  if (change === null || change === 0) return null;
  return change > 0 ? `up ${change}` : `down ${-change}`;
}

export function LeaderboardRow({ row, isYou = false }: LeaderboardRowProps) {
  const moved = changeText(row.change);
  return (
    <li className={`${styles.row} ${isYou ? styles.you : ''}`} aria-current={isYou ? 'true' : undefined}>
      <span className={styles.rank}>{row.rank}</span>
      <StatusDot online={row.connected} />
      <span className={styles.name}>
        {row.name}
        {isYou ? <span className={styles.srOnly}> (you)</span> : null}
      </span>
      {moved ? (
        <span className={row.change! > 0 ? styles.up : styles.down}>
          {row.change! > 0 ? '▲' : '▼'}
          <span className={styles.srOnly}>{moved}</span>
        </span>
      ) : null}
      <span className={styles.score}>{row.score}</span>
    </li>
  );
}

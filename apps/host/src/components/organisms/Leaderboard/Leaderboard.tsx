import type { LeaderboardRow as Row } from '@/shared/protocol';
import { LeaderboardRow } from '../../molecules/LeaderboardRow';
import styles from './Leaderboard.module.scss';

export interface LeaderboardProps {
  title: string;
  rows: Row[];
  /** Show only the best N (ties at the edge are kept). Omit to show everyone. */
  limit?: number;
  /** Id of the row to mark as "you". */
  youId?: string;
}

export function Leaderboard({ title, rows, limit, youId }: LeaderboardProps) {
  const shown = limit === undefined ? rows : rows.filter((row, index) => index < limit || row.rank <= (rows[limit - 1]?.rank ?? 0));
  return (
    <section aria-labelledby="leaderboard-title">
      <h2 id="leaderboard-title" className={styles.title}>
        {title}
      </h2>
      {shown.length === 0 ? (
        <p className={styles.empty}>No players.</p>
      ) : (
        <ol className={styles.list}>
          {shown.map((row) => (
            <LeaderboardRow key={row.id} row={row} isYou={row.id === youId} />
          ))}
        </ol>
      )}
      {shown.length < rows.length ? <p className={styles.more}>and {rows.length - shown.length} more</p> : null}
    </section>
  );
}

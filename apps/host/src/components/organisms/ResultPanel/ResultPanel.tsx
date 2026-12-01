import type { PlayerView } from '@/shared/protocol';
import styles from './ResultPanel.module.scss';

export interface ResultPanelProps {
  /** The answer text that was right. */
  correctText: string;
  outcome: NonNullable<PlayerView['reveal']>['outcome'];
  /** False when the player let the time run out. */
  answered: boolean;
  score: number;
  rank: number | null;
  playerCount: number;
}

const ordinal = (n: number) => {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
};

/** What this player earned on the question that just closed. */
export function ResultPanel({ correctText, outcome, answered, score, rank, playerCount }: ResultPanelProps) {
  const right = outcome?.correct === true;
  const headline = right ? 'Correct!' : answered ? 'Not quite' : 'No answer';
  return (
    <section className={`${styles.panel} ${right ? styles.right : styles.wrong}`} aria-live="polite">
      <h1 className={styles.headline}>{headline}</h1>
      {right && outcome ? (
        <p className={styles.points}>
          +{outcome.points}
          {outcome.bonus > 0 ? <span className={styles.bonus}> (includes +{outcome.bonus} streak bonus)</span> : null}
        </p>
      ) : (
        <p className={styles.points}>+0</p>
      )}
      <p className={styles.answer}>The answer was {correctText}.</p>
      <dl className={styles.stats}>
        <div>
          <dt>Score</dt>
          <dd>{score}</dd>
        </div>
        <div>
          <dt>Place</dt>
          <dd>{rank === null ? '–' : `${ordinal(rank)} of ${playerCount}`}</dd>
        </div>
      </dl>
    </section>
  );
}

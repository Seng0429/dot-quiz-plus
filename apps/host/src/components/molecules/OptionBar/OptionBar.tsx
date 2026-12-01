import { AnswerBadge } from '../../atoms/AnswerBadge';
import styles from './OptionBar.module.scss';

export interface OptionBarProps {
  index: number;
  text: string;
  /** Show how many chose it. Leave out while the question is open. */
  count?: number;
  /** Largest count among the options, to size the bar. */
  maxCount?: number;
  /** Set only at the reveal. */
  correct?: boolean;
}

export function OptionBar({ index, text, count, maxCount = 0, correct }: OptionBarProps) {
  const showCount = count !== undefined;
  const width = showCount && maxCount > 0 ? Math.round((count / maxCount) * 100) : 0;
  const state = correct === undefined ? '' : correct ? styles.right : styles.wrong;
  return (
    <li className={`${styles.option} ${state}`}>
      <AnswerBadge index={index} />
      <span className={styles.text}>{text}</span>
      {correct ? <span className={styles.tick}>Correct</span> : null}
      {showCount ? (
        <span className={styles.count} aria-label={`${count} players`}>
          {count}
        </span>
      ) : null}
      {showCount ? <span className={styles.bar} style={{ width: `${width}%` }} aria-hidden="true" /> : null}
    </li>
  );
}

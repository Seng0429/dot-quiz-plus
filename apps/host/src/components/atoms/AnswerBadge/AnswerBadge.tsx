import { OPTION_LABELS } from '@dotquiz/contract';
import styles from './AnswerBadge.module.scss';

export interface AnswerBadgeProps {
  /** 0 to 3 */
  index: number;
}

// A different shape for each answer, so color is never the only clue.
const SHAPES = ['▲', '◆', '●', '■'] as const;
const COLOR_CLASSES = [styles.a, styles.b, styles.c, styles.d] as const;

export function AnswerBadge({ index }: AnswerBadgeProps) {
  const label = OPTION_LABELS[index] ?? '?';
  return (
    <span className={`${styles.badge} ${COLOR_CLASSES[index] ?? ''}`} aria-label={`Answer ${label}`}>
      <span aria-hidden="true">{SHAPES[index] ?? ''}</span>
      <span aria-hidden="true">{label}</span>
    </span>
  );
}

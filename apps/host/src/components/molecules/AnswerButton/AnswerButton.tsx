import { AnswerBadge } from '../../atoms/AnswerBadge';
import styles from './AnswerButton.module.scss';

export interface AnswerButtonProps {
  index: number;
  text: string;
  disabled?: boolean;
  onPick: () => void;
}

/** A big tap target for one answer. Shape and letter, never color alone. */
export function AnswerButton({ index, text, disabled = false, onPick }: AnswerButtonProps) {
  return (
    <button type="button" className={`${styles.button} ${styles[`color${index}`] ?? ''}`} disabled={disabled} onClick={onPick}>
      <AnswerBadge index={index} />
      <span className={styles.text}>{text}</span>
    </button>
  );
}

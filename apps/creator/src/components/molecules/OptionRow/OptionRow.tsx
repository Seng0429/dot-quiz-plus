'use client';

import { useId } from 'react';
import { LIMITS, OPTION_LABELS } from '@dotquiz/contract';
import { TextField } from '../../atoms/TextField';
import { IconButton } from '../../atoms/IconButton';
import styles from './OptionRow.module.scss';

export interface OptionRowProps {
  /** 0 to 3 */
  index: number;
  text: string;
  /** Name shared by the radio buttons of one question. */
  groupName: string;
  isCorrect: boolean;
  canRemove: boolean;
  invalid?: boolean;
  onText: (text: string) => void;
  onMarkCorrect: () => void;
  onRemove: () => void;
}

export function OptionRow({ index, text, groupName, isCorrect, canRemove, invalid, onText, onMarkCorrect, onRemove }: OptionRowProps) {
  const radioId = useId();
  const label = OPTION_LABELS[index] ?? String(index + 1);
  return (
    <li className={`${styles.row} ${isCorrect ? styles.correct : ''}`}>
      <input id={radioId} className={styles.radio} type="radio" name={groupName} checked={isCorrect} onChange={onMarkCorrect} aria-label={`Answer ${label} is correct`} />
      <span className={styles.letter} aria-hidden="true">
        {label}
      </span>
      <div className={styles.text}>
        <TextField label={`Answer ${label}`} hideLabel value={text} limit={LIMITS.optionTextMax} invalid={invalid} placeholder={`Answer ${label}`} onChange={onText} />
      </div>
      <IconButton label={`Remove answer ${label}`} symbol="×" danger disabled={!canRemove} onClick={onRemove} />
    </li>
  );
}

'use client';

import { useId } from 'react';
import styles from './TextField.module.scss';

export interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Shows a counter. Typing past it is allowed (the quiz check explains it); the counter turns red. */
  limit?: number;
  multiline?: boolean;
  /** Hide the label visually (it stays for screen readers). For fields whose meaning is clear from their place. */
  hideLabel?: boolean;
  invalid?: boolean;
  placeholder?: string;
}

export function TextField({ label, value, onChange, limit, multiline = false, hideLabel = false, invalid = false, placeholder }: TextFieldProps) {
  const id = useId();
  const length = Array.from(value).length;
  const over = limit !== undefined && length > limit;
  const common = {
    id,
    value,
    placeholder,
    'aria-invalid': invalid || over ? true : undefined,
    className: `${styles.input} ${invalid || over ? styles.invalid : ''}`,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={hideLabel ? styles.hidden : styles.label}>
        {label}
      </label>
      {multiline ? (
        <textarea {...common} rows={2} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...common} type="text" onChange={(event) => onChange(event.target.value)} />
      )}
      {limit === undefined ? null : (
        <span className={`${styles.counter} ${over ? styles.over : ''}`} aria-label={`${length} of ${limit} characters`}>
          {length}/{limit}
        </span>
      )}
    </div>
  );
}

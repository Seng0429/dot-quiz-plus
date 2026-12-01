import type { ButtonHTMLAttributes } from 'react';
import styles from './IconButton.module.scss';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  /** What the button does. Always required: the symbol alone says nothing to a screen reader. */
  label: string;
  /** A short symbol such as ↑ ↓ × */
  symbol: string;
  danger?: boolean;
}

export function IconButton({ label, symbol, danger = false, type = 'button', className = '', ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} className={`${styles.button} ${danger ? styles.danger : ''} ${className}`} {...rest}>
      <span aria-hidden="true">{symbol}</span>
    </button>
  );
}

import { Button } from '@dotquiz/ui';
import styles from './ConfirmBar.module.scss';

export interface ConfirmBarProps {
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** An inline "are you sure?" for actions that throw work away. No pop-up, so it works with a screen reader and a keyboard. */
export function ConfirmBar({ message, confirmLabel, onConfirm, onCancel }: ConfirmBarProps) {
  return (
    <div role="alertdialog" aria-label={message} className={styles.bar}>
      <p className={styles.message}>{message}</p>
      <div className={styles.actions}>
        <Button onClick={onConfirm}>{confirmLabel}</Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

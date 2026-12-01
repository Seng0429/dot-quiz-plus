import { StatusDot } from '../../atoms/StatusDot';
import styles from './PlayerChip.module.scss';

export interface PlayerChipProps {
  name: string;
  connected: boolean;
  /** When given, shows a remove button. */
  onKick?: () => void;
}

export function PlayerChip({ name, connected, onKick }: PlayerChipProps) {
  return (
    <li className={`${styles.chip} ${connected ? '' : styles.away}`}>
      <StatusDot online={connected} />
      <span className={styles.name}>{name}</span>
      {onKick ? (
        <button type="button" className={styles.kick} onClick={onKick} aria-label={`Remove ${name}`}>
          ×
        </button>
      ) : null}
    </li>
  );
}

import styles from './StatusDot.module.scss';

export interface StatusDotProps {
  online: boolean;
}

export function StatusDot({ online }: StatusDotProps) {
  return <span className={`${styles.dot} ${online ? styles.online : styles.offline}`} role="img" aria-label={online ? 'online' : 'offline'} />;
}

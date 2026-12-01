import styles from './Pin.module.scss';

export interface PinProps {
  pin: string;
}

/** The game code, big enough to read from the back of a room. */
export function Pin({ pin }: PinProps) {
  return (
    <p className={styles.pin} aria-label={`Game code ${pin.split('').join(' ')}`}>
      <span aria-hidden="true">{pin.slice(0, 3)}</span>
      <span aria-hidden="true">{pin.slice(3)}</span>
    </p>
  );
}

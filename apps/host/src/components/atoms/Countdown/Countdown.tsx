'use client';

import { useEffect, useState } from 'react';
import styles from './Countdown.module.scss';

export interface CountdownProps {
  /** Epoch milliseconds when time runs out. */
  endsAt: number;
  now?: () => number;
}

const secondsLeft = (endsAt: number, now: () => number) => Math.max(0, Math.ceil((endsAt - now()) / 1000));

export function Countdown({ endsAt, now = Date.now }: CountdownProps) {
  const [seconds, setSeconds] = useState(() => secondsLeft(endsAt, now));

  useEffect(() => {
    setSeconds(secondsLeft(endsAt, now));
    const timer = setInterval(() => setSeconds(secondsLeft(endsAt, now)), 250);
    return () => clearInterval(timer);
  }, [endsAt, now]);

  return (
    <span className={styles.countdown} role="timer" aria-label={`${seconds} seconds left`}>
      {seconds}
    </span>
  );
}

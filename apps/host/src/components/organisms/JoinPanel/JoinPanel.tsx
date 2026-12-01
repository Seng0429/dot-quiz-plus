'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@dotquiz/ui';
import styles from './JoinPanel.module.scss';

export interface JoinPanelProps {
  /** Filled in when the player scanned the QR code. */
  initialPin?: string;
  busy?: boolean;
  /** Why the last attempt failed, or why the player was sent back here. */
  message?: string | null;
  onJoin: (pin: string, name: string) => void;
}

export function JoinPanel({ initialPin = '', busy = false, message = null, onJoin }: JoinPanelProps) {
  const [pin, setPin] = useState(initialPin.replace(/\D/g, '').slice(0, 6));
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!/^\d{6}$/.test(pin)) return setProblem('The game code has 6 digits.');
    if (trimmed.length === 0) return setProblem('Enter a nickname.');
    setProblem(null);
    onJoin(pin, trimmed);
  }

  const shown = problem ?? message;

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <h1 className={styles.title}>Join a game</h1>
      <label className={styles.field}>
        <span>Game code</span>
        <input
          className={styles.input}
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
        />
      </label>
      <label className={styles.field}>
        <span>Nickname</span>
        <input className={styles.input} autoComplete="nickname" maxLength={20} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      {shown ? (
        <p role="alert" className={styles.error}>
          {shown}
        </p>
      ) : null}
      <Button type="submit" disabled={busy}>
        {busy ? 'Joining…' : 'Join'}
      </Button>
    </form>
  );
}

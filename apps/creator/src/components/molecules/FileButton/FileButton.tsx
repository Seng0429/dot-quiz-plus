'use client';

import { useId } from 'react';
import styles from './FileButton.module.scss';

export interface FileButtonProps {
  label: string;
  accept: string;
  onFile: (file: File) => void;
}

/** Looks like a button, opens the file picker, works with the keyboard through the real file input. */
export function FileButton({ label, accept, onFile }: FileButtonProps) {
  const id = useId();
  return (
    <label htmlFor={id} className={styles.button}>
      {label}
      <input
        id={id}
        className={styles.input}
        type="file"
        accept={accept}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = ''; // choosing the same file again should still work
        }}
      />
    </label>
  );
}

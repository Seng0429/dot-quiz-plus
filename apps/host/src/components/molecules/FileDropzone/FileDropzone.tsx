'use client';

import { useId, useState, type DragEvent } from 'react';
import styles from './FileDropzone.module.scss';

export interface FileDropzoneProps {
  accept: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}

/** Choose a file or drop one on it. Works with the keyboard through the real file input. */
export function FileDropzone({ accept, label, hint, disabled, onFile }: FileDropzoneProps) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !disabled) onFile(file);
  };

  return (
    <label
      htmlFor={inputId}
      className={`${styles.zone} ${dragging ? styles.dragging : ''} ${disabled ? styles.disabled : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <span className={styles.label}>{label}</span>
      {hint ? <span className={styles.hint}>{hint}</span> : null}
      <input
        id={inputId}
        className={styles.input}
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = ''; // picking the same file again should still trigger a check
        }}
      />
    </label>
  );
}

'use client';

import { useState } from 'react';
import { LIMITS, parseQuizJson, type Problem, type Quiz } from '@dotquiz/contract';
import { readFileText } from '@/lib/readFileText';
import { FileDropzone } from '../../molecules/FileDropzone';
import { ProblemList } from '../../molecules/ProblemList';
import styles from './ImportPanel.module.scss';

export interface ImportPanelProps {
  /** Called only with a quiz that passed the check. */
  onQuiz: (quiz: Quiz) => void;
  busy?: boolean;
  /** Problems the server found (it checks again, whatever this browser said). */
  serverProblems?: Problem[];
  serverMessage?: string | null;
}

/**
 * Pick a quiz file. It is checked here first for a quick answer; the server checks it again,
 * because the browser is not trusted. A file with problems never starts a game.
 */
export function ImportPanel({ onQuiz, busy = false, serverProblems = [], serverMessage = null }: ImportPanelProps) {
  const [localProblems, setLocalProblems] = useState<Problem[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);

  async function handleFile(file: File) {
    setFileName(file.name);
    setLocalProblems([]);
    if (file.size > LIMITS.fileMaxBytes) {
      setLocalProblems([{ path: 'file', message: `This file is larger than ${LIMITS.fileMaxBytes / 1024} KB. A quiz file is much smaller than that.` }]);
      return;
    }
    let text: string;
    try {
      text = await readFileText(file);
    } catch {
      setLocalProblems([{ path: 'file', message: 'This file could not be read.' }]);
      return;
    }
    const checked = parseQuizJson(text);
    if (checked.ok) onQuiz(checked.quiz);
    else setLocalProblems(checked.problems);
  }

  const problems = localProblems.length > 0 ? localProblems : serverProblems;
  const title = fileName ? `${fileName} cannot be used yet. Fix these and choose it again:` : 'This file cannot be used yet:';

  return (
    <div className={styles.panel}>
      <FileDropzone
        accept=".json,application/json"
        label={busy ? 'Starting your game…' : 'Choose a quiz file or drop it here'}
        hint="A .json file exported from dotQuiz Creator"
        disabled={busy}
        onFile={handleFile}
      />
      <ProblemList title={title} problems={problems} />
      {problems.length === 0 && serverMessage ? (
        <p role="alert" className={styles.message}>
          {serverMessage}
        </p>
      ) : null}
    </div>
  );
}

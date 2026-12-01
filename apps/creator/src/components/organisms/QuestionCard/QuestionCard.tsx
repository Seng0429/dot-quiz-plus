'use client';

import { useId } from 'react';
import { LIMITS, type Problem } from '@dotquiz/contract';
import type { DraftQuestion } from '@/store/draft';
import { IconButton } from '../../atoms/IconButton';
import { TextField } from '../../atoms/TextField';
import { OptionRow } from '../../molecules/OptionRow';
import styles from './QuestionCard.module.scss';

export interface QuestionCardProps {
  question: DraftQuestion;
  /** 0-based position */
  index: number;
  total: number;
  problems: Problem[];
  canDuplicate: boolean;
  onText: (text: string) => void;
  onOptionText: (option: number, text: string) => void;
  onAddOption: () => void;
  onRemoveOption: (option: number) => void;
  onMarkCorrect: (option: number) => void;
  onTime: (seconds: number) => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

export function QuestionCard({
  question,
  index,
  total,
  problems,
  canDuplicate,
  onText,
  onOptionText,
  onAddOption,
  onRemoveOption,
  onMarkCorrect,
  onTime,
  onMove,
  onDuplicate,
  onRemove,
}: QuestionCardProps) {
  const timeId = useId();
  const groupName = `correct-${question.id}`;
  const number = index + 1;
  const invalidPaths = new Set(problems.map((p) => p.path));

  return (
    <li className={`${styles.card} ${problems.length > 0 ? styles.hasProblems : ''}`}>
      <article aria-label={`Question ${number}`}>
        <header className={styles.header}>
          <h3 className={styles.title}>Question {number}</h3>
          <div className={styles.tools}>
            <IconButton label={`Move question ${number} up`} symbol="↑" disabled={index === 0} onClick={() => onMove(-1)} />
            <IconButton label={`Move question ${number} down`} symbol="↓" disabled={index === total - 1} onClick={() => onMove(1)} />
            <IconButton label={`Duplicate question ${number}`} symbol="⧉" disabled={!canDuplicate} onClick={onDuplicate} />
            <IconButton label={`Delete question ${number}`} symbol="×" danger onClick={onRemove} />
          </div>
        </header>

        <TextField label={`Question ${number} text`} hideLabel placeholder="Type your question" value={question.text} limit={LIMITS.questionTextMax} multiline invalid={invalidPaths.has(`questions[${index}].text`)} onChange={onText} />

        <fieldset className={styles.options}>
          <legend className={styles.legend}>Answers. Select the correct one.</legend>
          <ul className={styles.optionList}>
            {question.options.map((text, option) => (
              <OptionRow
                key={option}
                index={option}
                text={text}
                groupName={groupName}
                isCorrect={question.correct === option}
                canRemove={question.options.length > LIMITS.optionsMin}
                invalid={invalidPaths.has(`questions[${index}].options[${option}]`)}
                onText={(value) => onOptionText(option, value)}
                onMarkCorrect={() => onMarkCorrect(option)}
                onRemove={() => onRemoveOption(option)}
              />
            ))}
          </ul>
          {question.options.length < LIMITS.optionsMax ? (
            <button type="button" className={styles.addOption} onClick={onAddOption}>
              + Add an answer
            </button>
          ) : null}
        </fieldset>

        <div className={styles.time}>
          <label htmlFor={timeId}>Time to answer (seconds)</label>
          <input
            id={timeId}
            className={styles.timeInput}
            type="number"
            inputMode="numeric"
            min={LIMITS.timeMin}
            max={LIMITS.timeMax}
            value={question.time === 0 ? '' : question.time}
            aria-invalid={invalidPaths.has(`questions[${index}].time`) ? true : undefined}
            onChange={(event) => onTime(event.target.value === '' ? 0 : Number(event.target.value))}
          />
        </div>

        {problems.length > 0 ? (
          <ul className={styles.problems}>
            {problems.map((problem, i) => (
              <li key={`${problem.path}-${i}`}>{problem.message}</li>
            ))}
          </ul>
        ) : null}
      </article>
    </li>
  );
}

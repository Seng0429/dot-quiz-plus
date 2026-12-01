import { Button } from '@dotquiz/ui';
import type { QuestionView } from '@/shared/protocol';
import { Countdown } from '../../atoms/Countdown';
import { OptionBar } from '../../molecules/OptionBar';
import styles from './QuestionPanel.module.scss';

export interface QuestionPanelProps {
  question: QuestionView;
  /** 'intro' shows the question for reading; 'question' accepts answers. */
  stage: 'intro' | 'question';
  endsAt: number | null;
  answered: number;
  playerCount: number;
  onSkip: () => void;
}

export function QuestionPanel({ question, stage, endsAt, answered, playerCount, onSkip }: QuestionPanelProps) {
  const open = stage === 'question';
  return (
    <section className={styles.panel} aria-labelledby="question-text">
      <header className={styles.header}>
        <p className={styles.progress}>
          Question {question.number} of {question.total}
        </p>
        {open && endsAt !== null ? <Countdown endsAt={endsAt} /> : null}
      </header>
      <h2 id="question-text" className={styles.text}>
        {question.text}
      </h2>
      {open ? (
        <ul className={styles.options}>
          {question.options.map((text, index) => (
            <OptionBar key={index} index={index} text={text} />
          ))}
        </ul>
      ) : (
        <p className={styles.ready}>Get ready…</p>
      )}
      <footer className={styles.footer}>
        {open ? (
          <p className={styles.answered}>
            {answered} of {playerCount} answered
          </p>
        ) : (
          <span />
        )}
        <Button variant="secondary" onClick={onSkip}>
          {open ? 'End question now' : 'Skip intro'}
        </Button>
      </footer>
    </section>
  );
}

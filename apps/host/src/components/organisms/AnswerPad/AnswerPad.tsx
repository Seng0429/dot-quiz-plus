import type { QuestionView } from '@/shared/protocol';
import { Countdown } from '../../atoms/Countdown';
import { AnswerButton } from '../../molecules/AnswerButton';
import styles from './AnswerPad.module.scss';

export interface AnswerPadProps {
  question: QuestionView;
  endsAt: number | null;
  answered: boolean;
  error?: string | null;
  onAnswer: (choice: number) => void;
}

export function AnswerPad({ question, endsAt, answered, error, onAnswer }: AnswerPadProps) {
  return (
    <section className={styles.pad} aria-labelledby="pad-question">
      <header className={styles.header}>
        <p className={styles.progress}>
          Question {question.number} of {question.total}
        </p>
        {endsAt !== null ? <Countdown endsAt={endsAt} /> : null}
      </header>
      <h1 id="pad-question" className={styles.text}>
        {question.text}
      </h1>
      <div className={styles.options}>
        {question.options.map((text, index) => (
          <AnswerButton key={index} index={index} text={text} disabled={answered} onPick={() => onAnswer(index)} />
        ))}
      </div>
      {answered ? (
        <p role="status" className={styles.sent}>
          Answer sent. Waiting for the others…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
    </section>
  );
}

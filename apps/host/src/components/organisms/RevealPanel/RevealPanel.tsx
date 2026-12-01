import { Button } from '@dotquiz/ui';
import type { QuestionView, RevealView } from '@/shared/protocol';
import { OptionBar } from '../../molecules/OptionBar';
import styles from './RevealPanel.module.scss';

export interface RevealPanelProps {
  question: QuestionView;
  reveal: RevealView;
  isLastQuestion: boolean;
  onNext: () => void;
}

/** After each question closes: how many chose each answer and which one was right. */
export function RevealPanel({ question, reveal, isLastQuestion, onNext }: RevealPanelProps) {
  const maxCount = Math.max(0, ...reveal.counts);
  return (
    <section className={styles.panel} aria-labelledby="reveal-text">
      <p className={styles.progress}>
        Question {question.number} of {question.total}
      </p>
      <h2 id="reveal-text" className={styles.text}>
        {question.text}
      </h2>
      <ul className={styles.options}>
        {question.options.map((text, index) => (
          <OptionBar key={index} index={index} text={text} count={reveal.counts[index] ?? 0} maxCount={maxCount} correct={index === reveal.correct} />
        ))}
      </ul>
      <p className={styles.silent}>{reveal.noAnswer === 0 ? 'Everyone answered.' : `${reveal.noAnswer} did not answer.`}</p>
      <div>
        <Button onClick={onNext}>{isLastQuestion ? 'Finish game' : 'Show leaderboard'}</Button>
      </div>
    </section>
  );
}

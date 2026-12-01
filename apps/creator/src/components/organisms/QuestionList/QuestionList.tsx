import { Button } from '@dotquiz/ui';
import { LIMITS, type Problem } from '@dotquiz/contract';
import type { DraftQuestion } from '@/store/draft';
import { QuestionCard } from '../QuestionCard';
import styles from './QuestionList.module.scss';

export interface QuestionListProps {
  questions: DraftQuestion[];
  problemsByQuestion: Map<number, Problem[]>;
  onAdd: () => void;
  onText: (index: number, text: string) => void;
  onOptionText: (index: number, option: number, text: string) => void;
  onAddOption: (index: number) => void;
  onRemoveOption: (index: number, option: number) => void;
  onMarkCorrect: (index: number, option: number) => void;
  onTime: (index: number, seconds: number) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onDuplicate: (index: number) => void;
  onRemove: (index: number) => void;
}

export function QuestionList({ questions, problemsByQuestion, onAdd, ...on }: QuestionListProps) {
  const full = questions.length >= LIMITS.questionsMax;
  return (
    <section className={styles.section} aria-labelledby="questions-heading">
      <h2 id="questions-heading" className={styles.heading}>
        Questions <span className={styles.count}>({questions.length} of {LIMITS.questionsMax})</span>
      </h2>
      {questions.length === 0 ? <p className={styles.empty}>No questions yet. Add your first one.</p> : null}
      <ol className={styles.list}>
        {questions.map((question, index) => (
          <QuestionCard
            key={question.id}
            question={question}
            index={index}
            total={questions.length}
            problems={problemsByQuestion.get(index) ?? []}
            canDuplicate={!full}
            onText={(text) => on.onText(index, text)}
            onOptionText={(option, text) => on.onOptionText(index, option, text)}
            onAddOption={() => on.onAddOption(index)}
            onRemoveOption={(option) => on.onRemoveOption(index, option)}
            onMarkCorrect={(option) => on.onMarkCorrect(index, option)}
            onTime={(seconds) => on.onTime(index, seconds)}
            onMove={(delta) => on.onMove(index, delta)}
            onDuplicate={() => on.onDuplicate(index)}
            onRemove={() => on.onRemove(index)}
          />
        ))}
      </ol>
      <div>
        <Button onClick={onAdd} disabled={full}>
          Add a question
        </Button>
        {full ? <span className={styles.full}> A quiz can have up to {LIMITS.questionsMax} questions.</span> : null}
      </div>
    </section>
  );
}

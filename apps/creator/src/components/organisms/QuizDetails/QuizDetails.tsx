import { LIMITS } from '@dotquiz/contract';
import { TextField } from '../../atoms/TextField';
import styles from './QuizDetails.module.scss';

export interface QuizDetailsProps {
  title: string;
  description: string;
  onTitle: (value: string) => void;
  onDescription: (value: string) => void;
}

export function QuizDetails({ title, description, onTitle, onDescription }: QuizDetailsProps) {
  return (
    <section className={styles.panel} aria-labelledby="details-heading">
      <h2 id="details-heading" className={styles.heading}>
        Quiz details
      </h2>
      <TextField label="Title" value={title} limit={LIMITS.titleMax} onChange={onTitle} />
      <TextField label="Description (optional)" value={description} limit={LIMITS.descriptionMax} multiline onChange={onDescription} />
    </section>
  );
}

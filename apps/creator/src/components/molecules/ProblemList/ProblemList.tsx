import type { Problem } from '@dotquiz/contract';
import styles from './ProblemList.module.scss';

export interface ProblemListProps {
  title: string;
  problems: Problem[];
  /** `alert` for something that just went wrong (an import); `status` for a calm to-do list. */
  tone?: 'alert' | 'status';
}

export function ProblemList({ title, problems, tone = 'alert' }: ProblemListProps) {
  if (problems.length === 0) return null;
  return (
    <section className={`${styles.box} ${tone === 'alert' ? styles.alert : styles.status}`} role={tone}>
      <h2 className={styles.title}>{title}</h2>
      <ul className={styles.list}>
        {problems.map((problem, index) => (
          <li key={`${problem.path}-${index}`}>{problem.message}</li>
        ))}
      </ul>
    </section>
  );
}

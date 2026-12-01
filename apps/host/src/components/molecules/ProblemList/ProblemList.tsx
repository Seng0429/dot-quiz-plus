import type { Problem } from '@dotquiz/contract';
import styles from './ProblemList.module.scss';

export interface ProblemListProps {
  title: string;
  problems: Problem[];
}

export function ProblemList({ title, problems }: ProblemListProps) {
  if (problems.length === 0) return null;
  return (
    <section className={styles.box} role="alert">
      <h2 className={styles.title}>{title}</h2>
      <ul className={styles.list}>
        {problems.map((problem, index) => (
          <li key={`${problem.path}-${index}`}>{problem.message}</li>
        ))}
      </ul>
    </section>
  );
}

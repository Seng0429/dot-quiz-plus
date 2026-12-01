import styles from './WaitPanel.module.scss';

export interface WaitPanelProps {
  title: string;
  detail?: string;
}

/** "You're in", "Look at the screen", "Answer sent": the screens where there is nothing to do but wait. */
export function WaitPanel({ title, detail }: WaitPanelProps) {
  return (
    <section className={styles.panel} aria-live="polite">
      <h1 className={styles.title}>{title}</h1>
      {detail ? <p className={styles.detail}>{detail}</p> : null}
    </section>
  );
}

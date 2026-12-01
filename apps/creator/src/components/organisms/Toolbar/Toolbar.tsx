import { Button } from '@dotquiz/ui';
import { FileButton } from '../../molecules/FileButton';
import styles from './Toolbar.module.scss';

export interface ToolbarProps {
  canExport: boolean;
  /** One line that says where the draft stands, e.g. "30 questions, ready to export". */
  summary: string;
  saveStatus: 'saved' | 'unsaved' | 'unavailable';
  onImportFile: (file: File) => void;
  onExport: () => void;
  onReset: () => void;
}

const SAVE_TEXT = {
  saved: 'Draft saved in this browser.',
  unsaved: 'Saving…',
  unavailable: 'This browser is not saving your draft. Export your file to keep your work.',
} as const;

export function Toolbar({ canExport, summary, saveStatus, onImportFile, onExport, onReset }: ToolbarProps) {
  return (
    <section className={styles.bar} aria-label="Quiz file">
      <div className={styles.actions}>
        <FileButton label="Import quiz file" accept=".json,application/json" onFile={onImportFile} />
        <Button onClick={onExport} disabled={!canExport}>
          Export quiz.json
        </Button>
        <Button variant="secondary" onClick={onReset}>
          Start over
        </Button>
      </div>
      <p className={styles.summary} role="status">
        {summary}
      </p>
      <p className={styles.save}>{SAVE_TEXT[saveStatus]}</p>
    </section>
  );
}

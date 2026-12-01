'use client';

import { useMemo, useState } from 'react';
import { LIMITS, parseQuizJson, validateQuiz, type Problem, type Quiz } from '@dotquiz/contract';
import { ConfirmBar } from '@/components/molecules/ConfirmBar';
import { ProblemList } from '@/components/molecules/ProblemList';
import { QuestionList } from '@/components/organisms/QuestionList';
import { QuizDetails } from '@/components/organisms/QuizDetails';
import { Toolbar } from '@/components/organisms/Toolbar';
import { CreatorLayout } from '@/components/templates/CreatorLayout';
import { downloadJson, quizFilename } from '@/lib/downloadJson';
import { readFileText } from '@/lib/readFileText';
import { nanoid } from '@reduxjs/toolkit';
import { emptyDraft, fromQuiz, groupProblems, isBlank, toQuizInput } from '@/store/draft';
import { draftActions as actions } from '@/store/draftSlice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { useDraftPersistence } from '@/store/useDraftPersistence';

type Pending = { kind: 'import'; quiz: Quiz } | { kind: 'reset' } | null;

export interface CreatorPageProps {
  hostUrl: string;
}

/** The editor. The only place that connects the creator UI to the store, the file system and the validator. */
export function CreatorPage({ hostUrl }: CreatorPageProps) {
  const dispatch = useAppDispatch();
  const draft = useAppSelector((state) => state.draft);
  const persistence = useDraftPersistence();
  const [importProblems, setImportProblems] = useState<Problem[]>([]);
  const [importedName, setImportedName] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  // The same check the host runs. Whatever passes here is accepted there.
  const validation = useMemo(() => validateQuiz(toQuizInput(draft)), [draft]);
  const grouped = useMemo(() => groupProblems(validation.ok ? [] : validation.problems), [validation]);
  const problemCount = validation.ok ? 0 : validation.problems.length;

  const summary = validation.ok
    ? `${draft.questions.length} ${draft.questions.length === 1 ? 'question' : 'questions'}, ready to export.`
    : draft.questions.length === 0
      ? 'Add a title and at least one question to export.'
      : `${problemCount} ${problemCount === 1 ? 'problem' : 'problems'} to fix before you can export.`;

  const load = (quiz: Quiz) => {
    dispatch(actions.draftReplaced(fromQuiz(quiz, nanoid)));
    setImportProblems([]);
    setPending(null);
  };

  async function handleImport(file: File) {
    setImportedName(file.name);
    setImportProblems([]);
    if (file.size > LIMITS.fileMaxBytes) {
      setImportProblems([{ path: 'file', message: `This file is larger than ${LIMITS.fileMaxBytes / 1024} KB. A quiz file is much smaller than that.` }]);
      return;
    }
    let text: string;
    try {
      text = await readFileText(file);
    } catch {
      setImportProblems([{ path: 'file', message: 'This file could not be read.' }]);
      return;
    }
    const checked = parseQuizJson(text);
    if (!checked.ok) return setImportProblems(checked.problems);
    if (isBlank(draft)) load(checked.quiz);
    else setPending({ kind: 'import', quiz: checked.quiz });
  }

  function handleExport() {
    if (!validation.ok) return;
    downloadJson(quizFilename(validation.quiz.title), validation.quiz);
  }

  function confirmPending() {
    if (pending?.kind === 'import') return load(pending.quiz);
    persistence.forget();
    dispatch(actions.draftReplaced(emptyDraft()));
    setImportProblems([]);
    setPending(null);
  }

  return (
    <CreatorLayout hostUrl={hostUrl}>
      {persistence.restored ? <p role="status">Your earlier draft was restored from this browser.</p> : null}
      <Toolbar
        canExport={validation.ok}
        summary={summary}
        saveStatus={persistence.saveStatus}
        onImportFile={handleImport}
        onExport={handleExport}
        onReset={() => (isBlank(draft) ? undefined : setPending({ kind: 'reset' }))}
      />
      {pending ? (
        <ConfirmBar
          message={
            pending.kind === 'import'
              ? `Replace your current draft with "${pending.quiz.title}" (${pending.quiz.questions.length} questions)?`
              : 'Discard this draft and start a new quiz?'
          }
          confirmLabel={pending.kind === 'import' ? 'Replace draft' : 'Discard draft'}
          onConfirm={confirmPending}
          onCancel={() => setPending(null)}
        />
      ) : null}
      <ProblemList title={`${importedName ?? 'This file'} cannot be opened:`} problems={importProblems} />
      <QuizDetails
        title={draft.title}
        description={draft.description}
        onTitle={(value) => dispatch(actions.titleChanged(value))}
        onDescription={(value) => dispatch(actions.descriptionChanged(value))}
      />
      {draft.questions.length > 0 ? <ProblemList tone="status" title="Before you can export:" problems={grouped.general} /> : null}
      <QuestionList
        questions={draft.questions}
        problemsByQuestion={grouped.byQuestion}
        onAdd={() => dispatch(actions.questionAdded())}
        onText={(index, text) => dispatch(actions.questionTextChanged({ index, text }))}
        onOptionText={(index, option, text) => dispatch(actions.optionChanged({ index, option, text }))}
        onAddOption={(index) => dispatch(actions.optionAdded(index))}
        onRemoveOption={(index, option) => dispatch(actions.optionRemoved({ index, option }))}
        onMarkCorrect={(index, option) => dispatch(actions.correctChanged({ index, option }))}
        onTime={(index, time) => dispatch(actions.timeChanged({ index, time }))}
        onMove={(index, delta) => dispatch(actions.questionMoved({ from: index, to: index + delta }))}
        onDuplicate={(index) => dispatch(actions.questionDuplicated(index))}
        onRemove={(index) => dispatch(actions.questionRemoved(index))}
      />
    </CreatorLayout>
  );
}

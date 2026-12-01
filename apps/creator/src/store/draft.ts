import { LIMITS, QUIZ_FORMAT_ID, QUIZ_FORMAT_VERSION, type Problem, type Question, type Quiz } from '@dotquiz/contract';

/**
 * The quiz while it is being edited. It is allowed to be wrong (empty texts, a missing title):
 * people type before they finish. Only the exported file has to be valid.
 */
export interface DraftQuestion {
  /** Only for React keys and moving things around. Never written to the file. */
  id: string;
  text: string;
  options: string[];
  correct: number;
  time: number;
}

export interface Draft {
  title: string;
  description: string;
  questions: DraftQuestion[];
}

export const emptyDraft = (): Draft => ({ title: '', description: '', questions: [] });

export const newQuestion = (id: string): DraftQuestion => ({ id, text: '', options: ['', ''], correct: 0, time: LIMITS.timeDefault });

/** The plain object that the validator and the file use: no ids. */
export function toQuizInput(draft: Draft): Omit<Quiz, 'questions'> & { questions: Question[] } {
  return {
    format: QUIZ_FORMAT_ID,
    version: QUIZ_FORMAT_VERSION,
    title: draft.title,
    description: draft.description,
    questions: draft.questions.map(({ text, options, correct, time }) => ({ text, options: [...options], correct, time })),
  };
}

/** Builds an editable draft from a quiz that already passed the validator. */
export function fromQuiz(quiz: Quiz, makeId: () => string): Draft {
  return {
    title: quiz.title,
    description: quiz.description,
    questions: quiz.questions.map((q) => ({ id: makeId(), text: q.text, options: [...q.options], correct: q.correct, time: q.time })),
  };
}

export const isBlank = (draft: Draft) => draft.title === '' && draft.description === '' && draft.questions.length === 0;

export interface GroupedProblems {
  /** Problems about the title, description or the number of questions. */
  general: Problem[];
  /** Problems per question, by position (0-based). */
  byQuestion: Map<number, Problem[]>;
}

/** The validator reports paths like `questions[2].options[1]`; this sorts them by question so each card shows its own. */
export function groupProblems(problems: Problem[]): GroupedProblems {
  const grouped: GroupedProblems = { general: [], byQuestion: new Map() };
  for (const problem of problems) {
    const match = /^questions\[(\d+)\]/.exec(problem.path);
    if (!match) {
      grouped.general.push(problem);
      continue;
    }
    const index = Number(match[1]);
    grouped.byQuestion.set(index, [...(grouped.byQuestion.get(index) ?? []), problem]);
  }
  return grouped;
}

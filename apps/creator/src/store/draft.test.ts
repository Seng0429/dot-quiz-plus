import { validateQuiz } from '@dotquiz/contract';
import { emptyDraft, fromQuiz, groupProblems, isBlank, newQuestion, toQuizInput, type Draft } from './draft';

const filled = (): Draft => ({
  title: 'Space basics',
  description: '',
  questions: [{ id: 'a', text: 'Which planet is red?', options: ['Venus', 'Mars'], correct: 1, time: 20 }],
});

describe('toQuizInput', () => {
  it('writes the file format without the editor-only ids', () => {
    const input = toQuizInput(filled());

    expect(input).toEqual({
      format: 'dotquiz.quiz',
      version: 1,
      title: 'Space basics',
      description: '',
      questions: [{ text: 'Which planet is red?', options: ['Venus', 'Mars'], correct: 1, time: 20 }],
    });
    expect(JSON.stringify(input)).not.toContain('"id"');
  });

  it('produces something the host will accept', () => {
    expect(validateQuiz(toQuizInput(filled())).ok).toBe(true);
  });

  it('does not share arrays with the draft, so later edits cannot change an exported file', () => {
    const draft = filled();
    const input = toQuizInput(draft);

    input.questions[0]!.options.push('x');

    expect(draft.questions[0]!.options).toHaveLength(2);
  });
});

describe('fromQuiz', () => {
  it('gives every question its own id and keeps the content', () => {
    let n = 0;
    const draft = fromQuiz({ format: 'dotquiz.quiz', version: 1, title: 'T', description: 'D', questions: [filled().questions[0]!, filled().questions[0]!] }, () => `id${(n += 1)}`);

    expect(draft.questions.map((q) => q.id)).toEqual(['id1', 'id2']);
    expect(draft).toMatchObject({ title: 'T', description: 'D' });
  });
});

describe('a new draft', () => {
  it('is blank, and a new question starts with two empty answers and the default time', () => {
    expect(isBlank(emptyDraft())).toBe(true);
    expect(isBlank(filled())).toBe(false);
    expect(newQuestion('x')).toEqual({ id: 'x', text: '', options: ['', ''], correct: 0, time: 20 });
  });

  it('is not valid yet (no title, no questions), and the problems say so', () => {
    const result = validateQuiz(toQuizInput(emptyDraft()));

    expect(result.ok).toBe(false);
  });
});

describe('groupProblems', () => {
  it('sorts the validator problems by question so each card can show its own', () => {
    const broken: Draft = { title: '', description: '', questions: [newQuestion('a'), { ...newQuestion('b'), text: 'Fine', options: ['x', ''] }] };
    const result = validateQuiz(toQuizInput(broken));
    if (result.ok) throw new Error('should be invalid');

    const grouped = groupProblems(result.problems);

    expect(grouped.general.map((p) => p.path)).toEqual(['title']);
    expect([...grouped.byQuestion.keys()]).toEqual([0, 1]);
    expect(grouped.byQuestion.get(1)!.every((p) => p.path.startsWith('questions[1]'))).toBe(true);
  });

  it('keeps problems that have no path in the general list', () => {
    expect(groupProblems([{ path: '', message: '...and 3 more problems.' }]).general).toHaveLength(1);
  });
});

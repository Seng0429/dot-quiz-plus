import { validateQuiz } from '@dotquiz/contract';
import { toQuizInput } from './draft';
import { draftActions as a } from './draftSlice';
import { makeStore } from './store';

function store() {
  return makeStore();
}
const draft = (s: ReturnType<typeof store>) => s.getState().draft;

describe('draftSlice', () => {
  it('builds a valid quiz from nothing, step by step', () => {
    const s = store();
    s.dispatch(a.titleChanged('Space basics'));
    s.dispatch(a.questionAdded());
    s.dispatch(a.questionTextChanged({ index: 0, text: 'Which planet is red?' }));
    s.dispatch(a.optionChanged({ index: 0, option: 0, text: 'Venus' }));
    s.dispatch(a.optionChanged({ index: 0, option: 1, text: 'Mars' }));
    s.dispatch(a.correctChanged({ index: 0, option: 1 }));

    const result = validateQuiz(toQuizInput(draft(s)));

    expect(result.ok).toBe(true);
    expect(result.ok && result.quiz.questions[0]).toMatchObject({ options: ['Venus', 'Mars'], correct: 1, time: 20 });
  });

  it('gives each added question its own id', () => {
    const s = store();
    s.dispatch(a.questionAdded());
    s.dispatch(a.questionAdded());

    const ids = draft(s).questions.map((q) => q.id);

    expect(new Set(ids).size).toBe(2);
  });

  it('stops at 50 questions', () => {
    const s = store();
    for (let i = 0; i < 55; i += 1) s.dispatch(a.questionAdded());

    expect(draft(s).questions).toHaveLength(50);
  });

  it('adds options up to 4 and removes down to 2', () => {
    const s = store();
    s.dispatch(a.questionAdded());
    for (let i = 0; i < 5; i += 1) s.dispatch(a.optionAdded(0));
    expect(draft(s).questions[0]!.options).toHaveLength(4);

    for (let i = 0; i < 5; i += 1) s.dispatch(a.optionRemoved({ index: 0, option: 0 }));
    expect(draft(s).questions[0]!.options).toHaveLength(2);
  });

  it('keeps the correct answer pointing at the same text when an earlier option is removed', () => {
    const s = store();
    s.dispatch(a.questionAdded());
    s.dispatch(a.optionAdded(0));
    ['A text', 'B text', 'C text'].forEach((text, option) => s.dispatch(a.optionChanged({ index: 0, option, text })));
    s.dispatch(a.correctChanged({ index: 0, option: 2 }));

    s.dispatch(a.optionRemoved({ index: 0, option: 0 }));

    const q = draft(s).questions[0]!;
    expect(q.options).toEqual(['B text', 'C text']);
    expect(q.options[q.correct]).toBe('C text');
  });

  it('resets the correct answer to A when the correct option itself is removed', () => {
    const s = store();
    s.dispatch(a.questionAdded());
    s.dispatch(a.optionAdded(0));
    s.dispatch(a.correctChanged({ index: 0, option: 1 }));

    s.dispatch(a.optionRemoved({ index: 0, option: 1 }));

    expect(draft(s).questions[0]!.correct).toBe(0);
  });

  it('ignores a correct answer that is not an option', () => {
    const s = store();
    s.dispatch(a.questionAdded());

    s.dispatch(a.correctChanged({ index: 0, option: 3 }));

    expect(draft(s).questions[0]!.correct).toBe(0);
  });

  it('moves questions, and ignores moves that go outside the list', () => {
    const s = store();
    for (const text of ['one', 'two', 'three']) {
      s.dispatch(a.questionAdded());
      s.dispatch(a.questionTextChanged({ index: draft(s).questions.length - 1, text }));
    }

    s.dispatch(a.questionMoved({ from: 2, to: 0 }));
    s.dispatch(a.questionMoved({ from: 0, to: 9 }));
    s.dispatch(a.questionMoved({ from: -1, to: 1 }));

    expect(draft(s).questions.map((q) => q.text)).toEqual(['three', 'one', 'two']);
  });

  it('duplicates a question right after the original, with a new id and its own options', () => {
    const s = store();
    s.dispatch(a.questionAdded());
    s.dispatch(a.optionChanged({ index: 0, option: 0, text: 'x' }));

    s.dispatch(a.questionDuplicated(0));
    s.dispatch(a.optionChanged({ index: 1, option: 0, text: 'changed' }));

    const [first, copy] = draft(s).questions;
    expect(copy!.id).not.toBe(first!.id);
    expect(first!.options[0]).toBe('x');
    expect(copy!.options[0]).toBe('changed');
  });

  it('removes a question', () => {
    const s = store();
    s.dispatch(a.questionAdded());
    s.dispatch(a.questionAdded());

    s.dispatch(a.questionRemoved(0));

    expect(draft(s).questions).toHaveLength(1);
  });

  it('keeps time as a whole number, and 0 when it is not a number, so the validator can explain it', () => {
    const s = store();
    s.dispatch(a.questionAdded());

    s.dispatch(a.timeChanged({ index: 0, time: 12.6 }));
    expect(draft(s).questions[0]!.time).toBe(13);
    s.dispatch(a.timeChanged({ index: 0, time: NaN }));
    expect(draft(s).questions[0]!.time).toBe(0);
  });

  it('ignores edits to a question that does not exist', () => {
    const s = store();

    s.dispatch(a.questionTextChanged({ index: 4, text: 'x' }));
    s.dispatch(a.optionAdded(4));
    s.dispatch(a.questionRemoved(4));

    expect(draft(s).questions).toEqual([]);
  });

  it('replaces everything when a draft is loaded', () => {
    const s = store();
    s.dispatch(a.titleChanged('old'));

    s.dispatch(a.draftReplaced({ title: 'new', description: 'd', questions: [] }));

    expect(draft(s)).toEqual({ title: 'new', description: 'd', questions: [] });
  });
});

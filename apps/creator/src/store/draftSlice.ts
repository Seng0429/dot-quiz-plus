import { createSlice, nanoid, type PayloadAction } from '@reduxjs/toolkit';
import { LIMITS } from '@dotquiz/contract';
import { emptyDraft, newQuestion, type Draft } from './draft';

const clampTime = (value: number) => (Number.isFinite(value) ? Math.round(value) : 0);

export const draftSlice = createSlice({
  name: 'draft',
  initialState: emptyDraft(),
  reducers: {
    /** Replace everything: opening a saved draft, importing a file, or starting over. */
    draftReplaced: (_state, action: PayloadAction<Draft>) => action.payload,
    titleChanged: (state, action: PayloadAction<string>) => {
      state.title = action.payload;
    },
    descriptionChanged: (state, action: PayloadAction<string>) => {
      state.description = action.payload;
    },
    questionAdded: {
      reducer: (state, action: PayloadAction<{ id: string }>) => {
        if (state.questions.length < LIMITS.questionsMax) state.questions.push(newQuestion(action.payload.id));
      },
      prepare: () => ({ payload: { id: nanoid() } }),
    },
    questionDuplicated: {
      reducer: (state, action: PayloadAction<{ index: number; id: string }>) => {
        const source = state.questions[action.payload.index];
        if (!source || state.questions.length >= LIMITS.questionsMax) return;
        state.questions.splice(action.payload.index + 1, 0, { ...source, options: [...source.options], id: action.payload.id });
      },
      prepare: (index: number) => ({ payload: { index, id: nanoid() } }),
    },
    questionRemoved: (state, action: PayloadAction<number>) => {
      state.questions.splice(action.payload, 1);
    },
    questionMoved: (state, action: PayloadAction<{ from: number; to: number }>) => {
      const { from, to } = action.payload;
      if (from === to || from < 0 || to < 0 || from >= state.questions.length || to >= state.questions.length) return;
      const [moved] = state.questions.splice(from, 1);
      if (moved) state.questions.splice(to, 0, moved);
    },
    questionTextChanged: (state, action: PayloadAction<{ index: number; text: string }>) => {
      const question = state.questions[action.payload.index];
      if (question) question.text = action.payload.text;
    },
    optionChanged: (state, action: PayloadAction<{ index: number; option: number; text: string }>) => {
      const question = state.questions[action.payload.index];
      if (question && action.payload.option < question.options.length) question.options[action.payload.option] = action.payload.text;
    },
    optionAdded: (state, action: PayloadAction<number>) => {
      const question = state.questions[action.payload];
      if (question && question.options.length < LIMITS.optionsMax) question.options.push('');
    },
    optionRemoved: (state, action: PayloadAction<{ index: number; option: number }>) => {
      const question = state.questions[action.payload.index];
      const { option } = action.payload;
      if (!question || question.options.length <= LIMITS.optionsMin || option >= question.options.length) return;
      question.options.splice(option, 1);
      // Keep pointing at the same answer: removing one before it moves it up, removing it itself resets to A.
      if (question.correct === option) question.correct = 0;
      else if (question.correct > option) question.correct -= 1;
    },
    correctChanged: (state, action: PayloadAction<{ index: number; option: number }>) => {
      const question = state.questions[action.payload.index];
      if (question && action.payload.option < question.options.length) question.correct = action.payload.option;
    },
    timeChanged: (state, action: PayloadAction<{ index: number; time: number }>) => {
      const question = state.questions[action.payload.index];
      if (question) question.time = clampTime(action.payload.time);
    },
  },
});

export const draftActions = draftSlice.actions;

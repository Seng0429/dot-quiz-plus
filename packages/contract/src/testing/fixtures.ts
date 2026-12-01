import type { Quiz } from '../types';

/** A small valid quiz that tests copy and break one field at a time. */
export function validQuizInput(): Record<string, unknown> {
  return {
    format: 'dotquiz.quiz',
    version: 1,
    title: 'Space basics',
    description: 'Warm-up questions',
    questions: [
      { text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1, time: 20 },
      { text: 'How many moons does Earth have?', options: ['0', '1', '2'], correct: 1 },
    ],
  };
}

export function validQuiz(): Quiz {
  return {
    format: 'dotquiz.quiz',
    version: 1,
    title: 'Space basics',
    description: 'Warm-up questions',
    questions: [
      { text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1, time: 20 },
      { text: 'How many moons does Earth have?', options: ['0', '1', '2'], correct: 1, time: 20 },
    ],
  };
}

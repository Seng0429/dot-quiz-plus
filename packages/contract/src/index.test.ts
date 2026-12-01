import { QUIZ_FORMAT_ID, QUIZ_FORMAT_VERSION, RESULTS_FORMAT_ID, RESULTS_FORMAT_VERSION } from './index';

describe('contract format identifiers', () => {
  it('starts both formats at version 1', () => {
    expect(QUIZ_FORMAT_VERSION).toBe(1);
    expect(RESULTS_FORMAT_VERSION).toBe(1);
  });

  it('uses distinct format ids so a quiz can never be mistaken for a result', () => {
    expect(QUIZ_FORMAT_ID).not.toBe(RESULTS_FORMAT_ID);
  });
});

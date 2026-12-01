/** Every size limit in one place, so the validator, the editor and the docs can never disagree. */
export const LIMITS = {
  titleMax: 80,
  descriptionMax: 300,
  questionsMin: 1,
  questionsMax: 50,
  questionTextMax: 200,
  optionsMin: 2,
  optionsMax: 4,
  optionTextMax: 100,
  timeMin: 5,
  timeMax: 120,
  timeDefault: 20,
  /** A quiz file is text; anything bigger than this is refused before it is even parsed. */
  fileMaxBytes: 256 * 1024,
} as const;

/** Answer labels shown to people and written in the results file. Index 0 is A. */
export const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;
export type OptionLabel = (typeof OPTION_LABELS)[number];

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QuestionPanel, type QuestionPanelProps } from './QuestionPanel';

const props = (overrides: Partial<QuestionPanelProps> = {}): QuestionPanelProps => ({
  question: { number: 1, total: 2, text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter'], timeSeconds: 20 },
  stage: 'question',
  endsAt: Date.now() + 20_000,
  answered: 2,
  playerCount: 5,
  onSkip: jest.fn(),
  ...overrides,
});

describe('QuestionPanel', () => {
  it('shows the question, the options, the timer and how many have answered', () => {
    render(<QuestionPanel {...props()} />);

    expect(screen.getByRole('heading', { name: 'Which planet is the Red Planet?' })).toBeInTheDocument();
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Mars')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.getByText('2 of 5 answered')).toBeInTheDocument();
  });

  it('does not show which answer is right, and shows no counts, while the question is open', () => {
    render(<QuestionPanel {...props()} />);

    expect(screen.queryByText('Correct')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/players$/)).not.toBeInTheDocument();
  });

  it('shows only the question while players read it (intro), with a way to skip', async () => {
    const onSkip = jest.fn();
    render(<QuestionPanel {...props({ stage: 'intro', onSkip })} />);

    expect(screen.queryByText('Mars')).not.toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Skip intro' }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});

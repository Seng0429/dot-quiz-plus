import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RevealPanel } from './RevealPanel';

const question = { number: 1, total: 2, text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], timeSeconds: 20 };

describe('RevealPanel', () => {
  it('shows how many chose each answer and marks the correct one', () => {
    render(<RevealPanel question={question} reveal={{ correct: 1, counts: [1, 9, 1, 0], noAnswer: 2 }} isLastQuestion={false} onNext={jest.fn()} />);

    expect(screen.getAllByLabelText(/players$/).map((el) => el.textContent)).toEqual(['1', '9', '1', '0']);
    expect(screen.getAllByText('Correct')).toHaveLength(1);
    expect(screen.getByText('Mars').closest('li')).toHaveTextContent('Correct');
    expect(screen.getByText('2 did not answer.')).toBeInTheDocument();
  });

  it('offers the leaderboard next, or finishing after the last question', async () => {
    const onNext = jest.fn();
    const { rerender } = render(<RevealPanel question={question} reveal={{ correct: 1, counts: [0, 1, 0, 0], noAnswer: 0 }} isLastQuestion={false} onNext={onNext} />);
    await userEvent.click(screen.getByRole('button', { name: 'Show leaderboard' }));
    rerender(<RevealPanel question={question} reveal={{ correct: 1, counts: [0, 1, 0, 0], noAnswer: 0 }} isLastQuestion onNext={onNext} />);

    expect(screen.getByRole('button', { name: 'Finish game' })).toBeInTheDocument();
    expect(screen.getByText('Everyone answered.')).toBeInTheDocument();
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnswerPad } from './AnswerPad';

const question = { number: 2, total: 5, text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter'], timeSeconds: 20 };

describe('AnswerPad', () => {
  it('shows the question and one button per answer, and sends the tapped one', async () => {
    const onAnswer = jest.fn();
    render(<AnswerPad question={question} endsAt={Date.now() + 20_000} answered={false} onAnswer={onAnswer} />);

    expect(screen.getByText('Question 2 of 5')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: /Mars/ }));

    expect(onAnswer).toHaveBeenCalledWith(1);
  });

  it('locks the buttons once an answer is in', () => {
    render(<AnswerPad question={question} endsAt={null} answered onAnswer={jest.fn()} />);

    screen.getAllByRole('button').forEach((button) => expect(button).toBeDisabled());
    expect(screen.getByRole('status')).toHaveTextContent('Answer sent');
  });

  it('says why an answer was refused', () => {
    render(<AnswerPad question={question} endsAt={null} answered={false} error="Time is up for this question." onAnswer={jest.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Time is up');
  });
});

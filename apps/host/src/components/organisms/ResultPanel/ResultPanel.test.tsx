import { render, screen } from '@testing-library/react';
import { ResultPanel } from './ResultPanel';

const right = { correct: true, base: 875, bonus: 200, points: 1075, streak: 3 };
const wrong = { correct: false, base: 0, bonus: 0, points: 0, streak: 0 };

describe('ResultPanel', () => {
  it('celebrates a right answer with the points and the streak bonus', () => {
    render(<ResultPanel correctText="Mars" outcome={right} answered score={2075} rank={1} playerCount={12} />);

    expect(screen.getByRole('heading', { name: 'Correct!' })).toBeInTheDocument();
    expect(screen.getByText(/\+1075/)).toBeInTheDocument();
    expect(screen.getByText(/includes \+200 streak bonus/)).toBeInTheDocument();
    expect(screen.getByText('1st of 12')).toBeInTheDocument();
  });

  it('shows the right answer after a wrong one', () => {
    render(<ResultPanel correctText="Mars" outcome={wrong} answered score={500} rank={2} playerCount={3} />);

    expect(screen.getByRole('heading', { name: 'Not quite' })).toBeInTheDocument();
    expect(screen.getByText('The answer was Mars.')).toBeInTheDocument();
    expect(screen.getByText('2nd of 3')).toBeInTheDocument();
  });

  it('tells apart "no answer" from a wrong answer', () => {
    render(<ResultPanel correctText="Mars" outcome={wrong} answered={false} score={0} rank={3} playerCount={3} />);

    expect(screen.getByRole('heading', { name: 'No answer' })).toBeInTheDocument();
  });

  it.each([[11, '11th'], [12, '12th'], [13, '13th'], [21, '21st'], [22, '22nd'], [23, '23rd'], [4, '4th']])('writes place %i as %s', (rank, text) => {
    render(<ResultPanel correctText="x" outcome={wrong} answered score={0} rank={rank} playerCount={30} />);

    expect(screen.getByText(`${text} of 30`)).toBeInTheDocument();
  });
});

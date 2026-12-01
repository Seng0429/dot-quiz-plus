import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinalPanel, type FinalPanelProps } from './FinalPanel';

const props = (overrides: Partial<FinalPanelProps> = {}): FinalPanelProps => ({
  quizTitle: 'Space basics',
  leaderboard: [{ id: '1', rank: 1, name: 'Ana', score: 1975, change: null, connected: true }],
  resultsReady: true,
  onDownload: jest.fn(),
  onNewGame: jest.fn(),
  ...overrides,
});

describe('FinalPanel', () => {
  it('shows the final leaderboard and offers the download', async () => {
    const onDownload = jest.fn();
    render(<FinalPanel {...props({ onDownload })} />);

    expect(screen.getByRole('heading', { name: 'Game over: Space basics' })).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Download results' }));

    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it('keeps the download disabled until the results file has arrived', () => {
    render(<FinalPanel {...props({ resultsReady: false })} />);

    expect(screen.getByRole('button', { name: 'Download results' })).toBeDisabled();
  });

  it('starts a new game, and shows an error if the results could not be loaded', async () => {
    const onNewGame = jest.fn();
    render(<FinalPanel {...props({ onNewGame, error: 'The results are not ready yet.' })} />);

    expect(screen.getByRole('alert')).toHaveTextContent('not ready yet');
    await userEvent.click(screen.getByRole('button', { name: 'Start a new game' }));
    expect(onNewGame).toHaveBeenCalledTimes(1);
  });
});

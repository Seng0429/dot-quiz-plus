import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LobbyPanel, type LobbyPanelProps } from './LobbyPanel';

const props = (overrides: Partial<LobbyPanelProps> = {}): LobbyPanelProps => ({
  pin: '123456',
  joinUrl: 'http://192.168.1.20:3001/play?pin=123456',
  players: [],
  locked: false,
  onStart: jest.fn(),
  onToggleLock: jest.fn(),
  onKick: jest.fn(),
  ...overrides,
});

describe('LobbyPanel', () => {
  it('shows the game code and a QR code to join', () => {
    render(<LobbyPanel {...props()} />);

    expect(screen.getByLabelText('Game code 1 2 3 4 5 6')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /qr code/i })).toBeInTheDocument();
    expect(screen.getByText('192.168.1.20:3001/play')).toBeInTheDocument();
  });

  it('cannot start until a player has joined', async () => {
    const onStart = jest.fn();
    const { rerender } = render(<LobbyPanel {...props({ onStart })} />);
    expect(screen.getByText('Waiting for players…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start game' })).toBeDisabled();

    rerender(<LobbyPanel {...props({ onStart, players: [{ id: 'a', name: 'Ana', connected: true }] })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start game' }));

    expect(screen.getByText('1 player')).toBeInTheDocument();
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('lists players, marks the ones who are offline, and lets the host remove one', async () => {
    const onKick = jest.fn();
    render(
      <LobbyPanel
        {...props({ onKick, players: [{ id: 'a', name: 'Ana', connected: true }, { id: 'b', name: 'Ben', connected: false }] })}
      />,
    );

    expect(screen.getByText('2 players')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: 'offline' })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Ben' }));

    expect(onKick).toHaveBeenCalledWith('b');
  });

  it('locks and unlocks the lobby', async () => {
    const onToggleLock = jest.fn();
    const { rerender } = render(<LobbyPanel {...props({ onToggleLock })} />);

    await userEvent.click(screen.getByRole('button', { name: 'Lock lobby' }));
    rerender(<LobbyPanel {...props({ onToggleLock, locked: true })} />);

    expect(onToggleLock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Unlock lobby' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows no QR code until the join address is known', () => {
    render(<LobbyPanel {...props({ joinUrl: null })} />);

    expect(screen.queryByRole('img', { name: /qr code/i })).not.toBeInTheDocument();
  });
});

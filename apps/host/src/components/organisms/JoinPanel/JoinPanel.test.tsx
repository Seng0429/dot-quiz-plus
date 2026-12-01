import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { JoinPanel } from './JoinPanel';

describe('JoinPanel', () => {
  it('joins with the code and a trimmed nickname', async () => {
    const onJoin = jest.fn();
    render(<JoinPanel onJoin={onJoin} />);

    await userEvent.type(screen.getByLabelText('Game code'), '123456');
    await userEvent.type(screen.getByLabelText('Nickname'), '  Ana ');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));

    expect(onJoin).toHaveBeenCalledWith('123456', 'Ana');
  });

  it('fills in the code from the QR link, keeping digits only', () => {
    render(<JoinPanel initialPin="12a34-56789" onJoin={jest.fn()} />);

    expect(screen.getByLabelText('Game code')).toHaveValue('123456');
  });

  it('asks for a 6-digit code and a nickname before contacting the server', async () => {
    const onJoin = jest.fn();
    render(<JoinPanel onJoin={onJoin} />);

    await userEvent.type(screen.getByLabelText('Game code'), '12');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert')).toHaveTextContent('6 digits');

    await userEvent.type(screen.getByLabelText('Game code'), '3456');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a nickname');
    expect(onJoin).not.toHaveBeenCalled();
  });

  it('shows the server message, for example a taken nickname', () => {
    render(<JoinPanel onJoin={jest.fn()} message="That nickname is taken. Pick another one." />);

    expect(screen.getByRole('alert')).toHaveTextContent('nickname is taken');
  });

  it('does not allow a second tap while joining', () => {
    render(<JoinPanel onJoin={jest.fn()} busy />);

    expect(screen.getByRole('button', { name: 'Joining…' })).toBeDisabled();
  });

  it('keeps non-digits out of the code field', async () => {
    render(<JoinPanel onJoin={jest.fn()} />);

    await userEvent.type(screen.getByLabelText('Game code'), '1a2b');

    expect(screen.getByLabelText('Game code')).toHaveValue('12');
  });
});

import { render, screen, within } from '@testing-library/react';
import type { LeaderboardRow } from '@/shared/protocol';
import { Leaderboard } from './Leaderboard';

const row = (id: string, rank: number, name: string, score: number, change: number | null = null): LeaderboardRow => ({ id, rank, name, score, change, connected: true });
const rows = [row('1', 1, 'Ana', 1900), row('2', 2, 'Ben', 900, -1), row('3', 2, 'Cho', 900, 1), row('4', 4, 'Dee', 100)];

describe('Leaderboard', () => {
  it('lists players in rank order with their scores', () => {
    render(<Leaderboard title="Leaderboard" rows={rows} />);

    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([expect.stringContaining('Ana'), expect.stringContaining('Ben'), expect.stringContaining('Cho'), expect.stringContaining('Dee')]);
    expect(items[0]).toHaveTextContent('1900');
  });

  it('shows ties with the same rank', () => {
    render(<Leaderboard title="Leaderboard" rows={rows} />);

    const items = screen.getAllByRole('listitem');
    expect(items[1]).toHaveTextContent(/^2/);
    expect(items[2]).toHaveTextContent(/^2/);
    expect(items[3]).toHaveTextContent(/^4/);
  });

  it('says in words who moved up or down, not only with arrows', () => {
    render(<Leaderboard title="Leaderboard" rows={rows} />);

    expect(screen.getByText('down 1')).toBeInTheDocument();
    expect(screen.getByText('up 1')).toBeInTheDocument();
  });

  it('shows only the top N, keeps everyone tied at the edge, and says how many are hidden', () => {
    render(<Leaderboard title="Leaderboard" rows={rows} limit={2} />);

    expect(screen.getAllByRole('listitem').map((i) => i.textContent)).toHaveLength(3); // Ana, Ben, Cho (tied 2nd)
    expect(screen.queryByText('Dee')).not.toBeInTheDocument();
    expect(screen.getByText('and 1 more')).toBeInTheDocument();
  });

  it('copes with an empty game', () => {
    render(<Leaderboard title="Leaderboard" rows={[]} />);

    expect(screen.getByText('No players.')).toBeInTheDocument();
  });
});

describe('Leaderboard: you', () => {
  it('marks the row that belongs to the viewer, for everyone including screen readers', () => {
    render(<Leaderboard title="Leaderboard" rows={rows} youId="2" />);

    const own = screen.getByText('Ben').closest('li')!;
    expect(own).toHaveAttribute('aria-current', 'true');
    expect(within(own).getByText('(you)')).toBeInTheDocument();
    expect(screen.getByText('Ana').closest('li')).not.toHaveAttribute('aria-current');
  });
});

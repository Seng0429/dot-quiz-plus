import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';

describe('Button', () => {
  it('renders its label and calls onClick when pressed', async () => {
    const onClick = jest.fn();
    render(<Button onClick={onClick}>Start game</Button>);

    await userEvent.click(screen.getByRole('button', { name: 'Start game' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not call onClick when disabled', async () => {
    const onClick = jest.fn();
    render(
      <Button disabled onClick={onClick}>
        Start game
      </Button>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Start game' }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('is a plain button by default so it never submits a form by accident', () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('type', 'button');
  });

  it('applies the variant class', () => {
    render(<Button variant="secondary">Back</Button>);
    expect(screen.getByRole('button', { name: 'Back' })).toHaveClass('secondary');
  });
});

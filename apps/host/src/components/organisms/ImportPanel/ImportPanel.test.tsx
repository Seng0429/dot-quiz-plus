import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { validQuizInput } from '@dotquiz/contract/testing';
import { ImportPanel } from './ImportPanel';

const file = (content: string, name = 'quiz.json') => new File([content], name, { type: 'application/json' });

describe('ImportPanel', () => {
  it('accepts a valid quiz file and passes the quiz on', async () => {
    const onQuiz = jest.fn();
    render(<ImportPanel onQuiz={onQuiz} />);

    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), file(JSON.stringify(validQuizInput())));

    await waitFor(() => expect(onQuiz).toHaveBeenCalledTimes(1));
    expect(onQuiz.mock.calls[0][0]).toMatchObject({ title: 'Space basics' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lists every problem in a broken file and does not start anything', async () => {
    const onQuiz = jest.fn();
    const broken = { ...validQuizInput(), title: '', questions: [{ text: 'Only one option', options: ['A'], correct: 3, time: 20 }] };
    render(<ImportPanel onQuiz={onQuiz} />);

    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), file(JSON.stringify(broken), 'bad.json'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('bad.json cannot be used yet');
    expect(alert.querySelectorAll('li').length).toBeGreaterThanOrEqual(3);
    expect(onQuiz).not.toHaveBeenCalled();
  });

  it('explains a file that is not JSON in plain words', async () => {
    const onQuiz = jest.fn();
    render(<ImportPanel onQuiz={onQuiz} />);

    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), file('this is not json'));

    expect(await screen.findByRole('alert')).toHaveTextContent(/json/i);
    expect(onQuiz).not.toHaveBeenCalled();
  });

  it('refuses a file over the size limit without reading it', async () => {
    const onQuiz = jest.fn();
    render(<ImportPanel onQuiz={onQuiz} />);

    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), file('x'.repeat(300 * 1024)));

    expect(await screen.findByRole('alert')).toHaveTextContent(/larger than 256 KB/);
    expect(onQuiz).not.toHaveBeenCalled();
  });

  it('shows what the server found when it rejects a file the browser accepted', () => {
    render(<ImportPanel onQuiz={jest.fn()} serverProblems={[{ path: 'title', message: 'Title is empty.' }]} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Title is empty.');
  });

  it('shows a server message when there is no problem list, and disables choosing while starting', () => {
    const { rerender } = render(<ImportPanel onQuiz={jest.fn()} serverMessage="The game could not be created." />);
    expect(screen.getByRole('alert')).toHaveTextContent('The game could not be created.');

    rerender(<ImportPanel onQuiz={jest.fn()} busy />);
    expect(screen.getByLabelText(/starting your game/i)).toBeDisabled();
  });
});

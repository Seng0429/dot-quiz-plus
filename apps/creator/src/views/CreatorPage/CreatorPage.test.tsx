import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { validateQuiz } from '@dotquiz/contract';
import { validQuizInput } from '@dotquiz/contract/testing';
import { makeStore } from '@/store/store';
import { DRAFT_STORAGE_KEY } from '@/store/persistence';
import { CreatorPage } from './CreatorPage';

const downloadJson = jest.fn();
jest.mock('@/lib/downloadJson', () => ({ ...jest.requireActual('@/lib/downloadJson'), downloadJson: (...args: unknown[]) => downloadJson(...args) }));

function renderPage() {
  render(
    <Provider store={makeStore()}>
      <CreatorPage hostUrl="http://localhost:3001" />
    </Provider>,
  );
}
const file = (content: unknown, name = 'quiz.json') => new File([typeof content === 'string' ? content : JSON.stringify(content)], name, { type: 'application/json' });
const importFile = (f: File) => userEvent.upload(screen.getByLabelText('Import quiz file'), f);
const exportButton = () => screen.getByRole('button', { name: 'Export quiz.json' });

async function buildSmallQuiz() {
  await userEvent.type(screen.getByLabelText('Title'), 'Space basics');
  await userEvent.click(screen.getByRole('button', { name: 'Add a question' }));
  await userEvent.type(screen.getByLabelText('Question 1 text'), 'Which planet is red?');
  await userEvent.type(screen.getByLabelText('Answer A'), 'Venus');
  await userEvent.type(screen.getByLabelText('Answer B'), 'Mars');
  await userEvent.click(screen.getByLabelText('Answer B is correct'));
}

beforeEach(() => {
  downloadJson.mockClear();
  window.localStorage.clear();
});

describe('CreatorPage: building a quiz', () => {
  it('starts empty, tells what is missing, and cannot export yet', () => {
    renderPage();

    expect(screen.getByText('Add a title and at least one question to export.')).toBeInTheDocument();
    expect(exportButton()).toBeDisabled();
  });

  it('builds a quiz and exports a file the host will accept, with no editor-only fields', async () => {
    renderPage();
    await buildSmallQuiz();

    expect(await screen.findByText('1 question, ready to export.')).toBeInTheDocument();
    await userEvent.click(exportButton());

    const [filename, data] = downloadJson.mock.calls[0]!;
    expect(filename).toBe('space-basics.quiz.json');
    expect(data).toEqual({
      format: 'dotquiz.quiz',
      version: 1,
      title: 'Space basics',
      description: '',
      questions: [{ text: 'Which planet is red?', options: ['Venus', 'Mars'], correct: 1, time: 20 }],
    });
    expect(validateQuiz(data).ok).toBe(true);
    expect(JSON.stringify(data)).not.toContain('"id"');
  });

  it('shows what is wrong on the question that has the problem, and blocks the export', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Title'), 'Quiz');
    await userEvent.click(screen.getByRole('button', { name: 'Add a question' }));

    const card = screen.getByRole('article', { name: 'Question 1' });
    expect(within(card).getAllByText(/is empty/).length).toBeGreaterThanOrEqual(3); // text and both answers
    expect(exportButton()).toBeDisabled();
    expect(screen.getByText(/problems to fix before you can export/)).toBeInTheDocument();
  });

  it('adds and removes answers within 2 to 4', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Add a question' }));

    await userEvent.click(screen.getByRole('button', { name: '+ Add an answer' }));
    await userEvent.click(screen.getByRole('button', { name: '+ Add an answer' }));
    expect(screen.queryByRole('button', { name: '+ Add an answer' })).not.toBeInTheDocument(); // 4 is the most
    expect(screen.getByLabelText('Answer D')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Remove answer D' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove answer C' }));
    expect(screen.getByRole('button', { name: 'Remove answer A' })).toBeDisabled(); // 2 is the fewest
  });

  it('reorders, duplicates and deletes questions', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Add a question' }));
    await userEvent.type(screen.getByLabelText('Question 1 text'), 'First');
    await userEvent.click(screen.getByRole('button', { name: 'Add a question' }));
    await userEvent.type(screen.getByLabelText('Question 2 text'), 'Second');

    await userEvent.click(screen.getByRole('button', { name: 'Move question 2 up' }));
    expect(screen.getByLabelText('Question 1 text')).toHaveValue('Second');

    await userEvent.click(screen.getByRole('button', { name: 'Duplicate question 1' }));
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByLabelText('Question 2 text')).toHaveValue('Second');

    await userEvent.click(screen.getByRole('button', { name: 'Delete question 1' }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('shows how much of each limit is used and turns red past it', async () => {
    renderPage();

    await userEvent.type(screen.getByLabelText('Title'), 'x'.repeat(81));

    expect(screen.getByLabelText('81 of 80 characters')).toHaveClass('over');
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('CreatorPage: importing', () => {
  it('opens a valid quiz file into an empty editor', async () => {
    renderPage();

    await importFile(file(validQuizInput()));

    expect(await screen.findByLabelText('Title')).toHaveValue('Space basics');
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
    expect(exportButton()).toBeEnabled();
  });

  it('lists every problem in a file that cannot be opened, and keeps the draft', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Title'), 'Keep me');

    await importFile(file({ ...validQuizInput(), title: '', questions: [] }, 'bad.json'));

    const alert = await screen.findByText('bad.json cannot be opened:');
    expect(alert.closest('section')!.querySelectorAll('li').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByLabelText('Title')).toHaveValue('Keep me');
  });

  it('explains a file that is not JSON, and one that is too big', async () => {
    renderPage();

    await importFile(file('not json'));
    expect(await screen.findByText(/not valid JSON/)).toBeInTheDocument();

    await importFile(file('x'.repeat(300 * 1024), 'huge.json'));
    expect(await screen.findByText(/larger than 256 KB/)).toBeInTheDocument();
  });

  it('asks before replacing a draft that has content, and keeps it if cancelled', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Title'), 'My work');

    await importFile(file(validQuizInput()));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Replace your current draft with "Space basics"');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Title')).toHaveValue('My work');

    await importFile(file(validQuizInput()));
    await userEvent.click(await screen.findByRole('button', { name: 'Replace draft' }));
    expect(screen.getByLabelText('Title')).toHaveValue('Space basics');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('opens the 30-question sample, and exports exactly the same quiz back (nothing lost on the way)', async () => {
    const sample = JSON.parse(readFileSync(join(__dirname, '../../../../../samples/quiz-30-questions.json'), 'utf8'));
    renderPage();

    await importFile(file(sample));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(30));
    await userEvent.click(exportButton());

    expect(downloadJson.mock.calls[0]![1]).toEqual(sample);
  });
});

describe('CreatorPage: start over', () => {
  it('asks first, then clears the editor and the saved copy', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Title'), 'Throw away');

    await userEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Discard draft' }));

    expect(screen.getByLabelText('Title')).toHaveValue('');
    expect(window.localStorage.getItem(DRAFT_STORAGE_KEY)).toBeNull();
  });

  it('does nothing on an empty draft', async () => {
    renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Start over' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('CreatorPage: the draft survives a reload', () => {
  beforeEach(() => jest.useFakeTimers({ advanceTimers: true }));
  afterEach(() => jest.useRealTimers());

  it('saves what you type in this browser, and brings it back next time', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Title'), 'Saved title');
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(await screen.findByText('Draft saved in this browser.')).toBeInTheDocument();

    document.body.innerHTML = ''; // the page is closed
    renderPage(); // and opened again

    expect(await screen.findByText('Your earlier draft was restored from this browser.')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Saved title');
  });

  it('says so when this browser cannot save', async () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    renderPage();

    await userEvent.type(screen.getByLabelText('Title'), 'x');
    act(() => {
      jest.advanceTimersByTime(500);
    });

    expect(await screen.findByText(/not saving your draft/)).toBeInTheDocument();
    setItem.mockRestore();
  });
});

describe('CreatorPage: next step', () => {
  it('links to the game host in a new tab', () => {
    renderPage();

    const link = screen.getByRole('link', { name: 'game host' });
    expect(link).toHaveAttribute('href', 'http://localhost:3001');
    expect(link).toHaveAttribute('target', '_blank');
  });
});

import { readFileText } from './readFileText';
import { downloadJson, resultsFilename } from './downloadJson';

describe('resultsFilename', () => {
  it('uses the quiz title and the end date', () => {
    expect(resultsFilename('Space Basics!', '2026-12-01T09:05:00.000Z')).toBe('dotquiz-results-space-basics-2026-12-01.json');
  });

  it('falls back when the title has no usable characters', () => {
    expect(resultsFilename('🚀🚀', '2026-12-01T09:05:00.000Z')).toBe('dotquiz-results-quiz-2026-12-01.json');
  });
});

describe('downloadJson', () => {
  it('offers the data as a named file and cleans up after itself', async () => {
    const created: Blob[] = [];
    URL.createObjectURL = jest.fn((blob: Blob | MediaSource) => {
      created.push(blob as Blob);
      return 'blob:fake';
    });
    URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('r.json');
      expect(this.href).toBe('blob:fake');
    });

    downloadJson('r.json', { a: 1 });

    expect(click).toHaveBeenCalledTimes(1);
    expect(await readFileText(created[0]!)).toBe(JSON.stringify({ a: 1 }, null, 2));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
    expect(document.querySelector('a[download]')).toBeNull();
    click.mockRestore();
  });
});

/** Saves `data` as a .json file through the browser (no server round trip). */
export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** e.g. dotquiz-results-space-basics-2026-12-01.json */
export function resultsFilename(quizTitle: string, endedAtIso: string): string {
  const slug = quizTitle.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'quiz';
  return `dotquiz-results-${slug}-${endedAtIso.slice(0, 10)}.json`;
}

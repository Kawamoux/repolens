export function renderSummary(report) {
  const files = report.files ?? [];
  const loc = files.reduce((sum, file) => sum + (file.loc ?? 0), 0);
  const largest = [...files].sort((a, b) => (b.loc ?? 0) - (a.loc ?? 0))[0];

  return {
    files: files.length,
    loc,
    largestFile: largest?.path ?? null,
    message: files.length > 10
      ? "This repository is ready for a deeper review."
      : "This repository is small enough for quick inspection."
  };
}

export function renderHtml(report) {
  const summary = renderSummary(report);
  return `
    <article>
      <h1>Demo Report</h1>
      <p>${summary.files} files, ${summary.loc} lines of code.</p>
    </article>
  `;
}

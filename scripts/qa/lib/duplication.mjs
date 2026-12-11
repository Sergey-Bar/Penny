/**
 * Approximate clone detection for the duplication gate.
 *
 * Meaningful lines (not comments, imports, exports or lone braces) are hashed in windows. A window
 * that appears in two places marks all its lines as duplicated. This is deliberately simple: it
 * catches copy-pasted blocks, not renamed variables, and it never needs a network or a scanner.
 */
const IGNORED =
  /^(?:\/\/|\/\*|\*|\*\/|import\b|export\b|\}|\)|\]|else\b|try\b|catch\b|\}|const\s*\{?$)/;

export function meaningfulLines(source) {
  return source
    .split(/\r?\n/)
    .map((line, index) => ({ line: line.trim(), index }))
    .filter(
      ({ line }) =>
        line.length >= 24 &&
        !IGNORED.test(line) &&
        !/^[{}()[\],;]+$/.test(line) &&
        !/^case\s/.test(line),
    );
}

/**
 * @param {{file: string, source: string}[]} files
 * @param {{window?: number}} [options]
 */
export function findDuplication(files, options = {}) {
  const window = options.window ?? 8;
  const seen = new Map();
  const duplicatedByFile = new Map();

  for (const { file, source } of files) {
    const lines = meaningfulLines(source);
    duplicatedByFile.set(file, { total: lines.length, duplicated: new Set() });
    for (let i = 0; i + window <= lines.length; i++) {
      const block = lines.slice(i, i + window);
      const key = block.map((row) => row.line).join("\n");
      const entry = seen.get(key);
      if (entry) entry.occurrences.push({ file, start: i });
      else seen.set(key, { occurrences: [{ file, start: i }], block });
    }
  }

  let duplicatedLines = 0;
  let totalLines = 0;
  for (const { total } of duplicatedByFile.values()) totalLines += total;
  const blocks = [];
  for (const entry of seen.values()) {
    if (entry.occurrences.length < 2) continue;
    const filesInBlock = [...new Set(entry.occurrences.map((row) => row.file))];
    // A block repeated inside one file is still duplication, so count it too.
    const positions = entry.occurrences.length;
    for (const row of entry.occurrences) {
      const stats = duplicatedByFile.get(row.file);
      if (!stats) continue;
      for (let offset = 0; offset < window; offset++) stats.duplicated.add(row.start + offset);
    }
    blocks.push({
      files: filesInBlock,
      occurrences: positions,
      lines: window,
      sample: entry.block[0].line.slice(0, 120),
    });
  }
  for (const stats of duplicatedByFile.values()) duplicatedLines += stats.duplicated.size;

  const filesWithDupes = [...duplicatedByFile.entries()]
    .filter(([, stats]) => stats.duplicated.size > 0)
    .map(([file, stats]) => ({
      file,
      duplicated: stats.duplicated.size,
      total: stats.total,
      ratio: stats.total ? stats.duplicated.size / stats.total : 0,
    }))
    .sort((a, b) => b.duplicated - a.duplicated);

  return {
    window,
    totalLines,
    duplicatedLines,
    ratio: totalLines ? duplicatedLines / totalLines : 0,
    blocks: blocks.sort((a, b) => b.occurrences - a.occurrences).slice(0, 20),
    files: filesWithDupes,
  };
}

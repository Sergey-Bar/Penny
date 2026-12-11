/**
 * Pure evaluator for the shrink-only complexity budget. Kept separate from the file walk so the
 * gate and its test share one rule.
 */
export function evaluateComplexity(rows, budget) {
  const totalDecisions = rows.reduce((sum, row) => sum + row.decisions, 0);
  const violations = [];
  const oversized = rows
    .filter((row) => row.lines > budget.lineHardCap || row.decisions > budget.decisionHardCap)
    .sort((a, b) => b.lines - a.lines);

  for (const row of oversized) {
    const allowance = budget.files[row.file];
    if (!allowance) {
      violations.push(
        `${row.file}: ${row.lines} lines / ${row.decisions} decisions, over the hard cap and not in the shrink list`,
      );
      continue;
    }
    if (row.lines > allowance.lines)
      violations.push(`${row.file}: ${row.lines} lines, above the ${allowance.lines} allowance`);
    if (row.decisions > allowance.decisions)
      violations.push(
        `${row.file}: ${row.decisions} decisions, above the ${allowance.decisions} allowance`,
      );
  }
  if (totalDecisions > Math.round(budget.totalDecisions * (1 + (budget.totalHeadroom ?? 0))))
    violations.push(
      `decision-token total ${totalDecisions}, above the ${budget.totalDecisions} baseline plus headroom`,
    );

  return { totalDecisions, oversized, violations };
}

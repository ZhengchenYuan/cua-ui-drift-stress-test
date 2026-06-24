import { readFile, writeFile, mkdir } from 'node:fs/promises';

type Row = {
  condition: string;
  strategy: string;
  task_success: boolean;
  steps: number;
  fallback_triggered: boolean;
  failure_reason: string;
};

const csvPath = 'results/results.csv';
const summaryPath = 'results/summary.md';

const csv = await readFile(csvPath, 'utf8');
const rows = parseCsv(csv);

const totalRuns = rows.length;
const totalSuccesses = rows.filter((row) => row.task_success).length;
const fallbackRuns = rows.filter((row) => row.fallback_triggered).length;

const byStrategy = rateBy(rows, 'strategy');
const byCondition = rateBy(rows, 'condition');

const interpretation =
  'The run shows how brittle single-representation strategies can be under targeted UI drift. Structural access handles layout and label changes when the DOM id remains stable, but fails when the selector changes or a modal blocks the click. Text access handles selector drift, but depends on the expected visible label and still lacks obstruction recovery. The hybrid fallback strategy combines these signals and recovers across all controlled conditions in this proof-of-concept.';

const summary = [
  '# UI Drift Stress Test Summary',
  '',
  `- Total runs: ${totalRuns}`,
  `- Total successes: ${totalSuccesses}`,
  `- Overall success rate: ${formatRate(totalSuccesses, totalRuns)}`,
  `- Fallback-triggered runs: ${fallbackRuns}`,
  '',
  '## Success Rate by Strategy',
  '',
  ...formatRates(byStrategy),
  '',
  '## Success Rate by Condition',
  '',
  ...formatRates(byCondition),
  '',
  '## Interpretation',
  '',
  interpretation,
  ''
].join('\n');

await mkdir('results', { recursive: true });
await writeFile(summaryPath, summary);

console.log(`Total runs: ${totalRuns}`);
console.log(`Total successes: ${totalSuccesses}`);
console.log(`Overall success rate: ${formatRate(totalSuccesses, totalRuns)}`);
console.log(`Fallback-triggered runs: ${fallbackRuns}`);
console.log('');
console.log('Success rate by strategy');
for (const line of formatRates(byStrategy)) {
  console.log(line);
}
console.log('');
console.log('Success rate by condition');
for (const line of formatRates(byCondition)) {
  console.log(line);
}
console.log('');
console.log(`Wrote ${summaryPath}`);

function parseCsv(content: string): Row[] {
  const lines = content.trim().split('\n');
  const dataLines = lines.slice(1);

  return dataLines.map((line) => {
    const [condition, strategy, task_success, steps, fallback_triggered, failure_reason = ''] = line.split(',');
    return {
      condition,
      strategy,
      task_success: task_success === 'true',
      steps: Number(steps),
      fallback_triggered: fallback_triggered === 'true',
      failure_reason
    };
  });
}

function rateBy(rows: Row[], key: 'strategy' | 'condition'): Map<string, { successes: number; total: number }> {
  const grouped = new Map<string, { successes: number; total: number }>();

  for (const row of rows) {
    const current = grouped.get(row[key]) ?? { successes: 0, total: 0 };
    current.total += 1;
    if (row.task_success) {
      current.successes += 1;
    }
    grouped.set(row[key], current);
  }

  return grouped;
}

function formatRates(grouped: Map<string, { successes: number; total: number }>): string[] {
  return [...grouped.entries()].map(([name, counts]) => {
    return `- ${name}: ${counts.successes}/${counts.total} (${formatRate(counts.successes, counts.total)})`;
  });
}

function formatRate(successes: number, total: number): string {
  if (total === 0) {
    return '0.0%';
  }

  return `${((successes / total) * 100).toFixed(1)}%`;
}

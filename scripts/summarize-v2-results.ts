import { mkdir, readFile, writeFile } from 'node:fs/promises';

type Row = {
  condition: string;
  agent: string;
  task_success: boolean;
  steps: number;
  fallbacks: number;
  recoveries: number;
  verification_checks: number;
  failure_reason: string;
  trace_file: string;
  screenshot_file: string;
};

const csvPath = 'results/v2_results.csv';
const summaryPath = 'results/v2_summary.md';

const rows = parseCsv(await readFile(csvPath, 'utf8'));
const totalRuns = rows.length;
const totalSuccesses = rows.filter((row) => row.task_success).length;
const totalFallbacks = rows.reduce((sum, row) => sum + row.fallbacks, 0);
const totalRecoveries = rows.reduce((sum, row) => sum + row.recoveries, 0);
const totalVerificationChecks = rows.reduce((sum, row) => sum + row.verification_checks, 0);

const byAgent = rateBy(rows, 'agent');
const byCondition = rateBy(rows, 'condition');

const interpretation =
  'V2 keeps the experiment deterministic but makes the task closer to a browser-agent loop: each policy must complete multiple fields, verify state, and record a trace. The structural agent is efficient when IDs are stable but brittle under selector drift and overlays. The semantic text agent tolerates selector drift but breaks when labels drift or action text becomes ambiguous. The hybrid resilient agent succeeds across the controlled stressors by combining structural attempts, semantic fallbacks, synonym handling, overlay recovery, retries, and verification.';

const summary = [
  '# V2 Mini Browser-Agent Stress Test Summary',
  '',
  `- Total runs: ${totalRuns}`,
  `- Total successes: ${totalSuccesses}`,
  `- Overall success rate: ${formatRate(totalSuccesses, totalRuns)}`,
  `- Total fallbacks: ${totalFallbacks}`,
  `- Total recoveries: ${totalRecoveries}`,
  `- Total verification checks: ${totalVerificationChecks}`,
  '',
  '## Success Rate by Agent',
  '',
  ...formatRates(byAgent),
  '',
  '## Success Rate by Condition',
  '',
  ...formatRates(byCondition),
  '',
  '## Failures',
  '',
  ...formatFailures(rows),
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
console.log(`Total fallbacks: ${totalFallbacks}`);
console.log(`Total recoveries: ${totalRecoveries}`);
console.log('');
console.log('Success rate by agent');
for (const line of formatRates(byAgent)) {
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
  return lines.slice(1).map((line) => {
    const [
      condition,
      agent,
      task_success,
      steps,
      fallbacks,
      recoveries,
      verification_checks,
      failure_reason = '',
      trace_file = '',
      screenshot_file = ''
    ] = line.split(',');

    return {
      condition,
      agent,
      task_success: task_success === 'true',
      steps: Number(steps),
      fallbacks: Number(fallbacks),
      recoveries: Number(recoveries),
      verification_checks: Number(verification_checks),
      failure_reason,
      trace_file,
      screenshot_file
    };
  });
}

function rateBy(rows: Row[], key: 'agent' | 'condition'): Map<string, { successes: number; total: number }> {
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

function formatFailures(rows: Row[]): string[] {
  const failures = rows.filter((row) => !row.task_success);
  if (failures.length === 0) {
    return ['- None'];
  }

  return failures.map((row) => `- ${row.condition} / ${row.agent}: ${row.failure_reason}`);
}

function formatRate(successes: number, total: number): string {
  if (total === 0) {
    return '0.0%';
  }

  return `${((successes / total) * 100).toFixed(1)}%`;
}

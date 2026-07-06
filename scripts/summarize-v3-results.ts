import { mkdir, readFile, writeFile } from 'node:fs/promises';

type Row = {
  condition: string;
  detector: string;
  element_id: string;
  role: string;
  visual_label: string;
  ocr_label: string;
  dom_label: string;
  bbox_iou: number;
  confidence: number;
  uncertain: boolean;
  conflict_reason: string;
  decision: string;
  ground_truth_actionable: boolean;
  correct_decision: boolean;
};

const csvPath = 'results/v3_affordance_results.csv';
const summaryPath = 'results/v3_affordance_summary.md';

const rows = parseCsv(await readFile(csvPath, 'utf8'));
const totalCases = rows.length;
const byDetector = groupByDetector(rows);

const summary = [
  '# V3 Hybrid Affordance Integration Summary',
  '',
  `- Total cases: ${totalCases}`,
  '',
  '## Correct Decision Rate by Detector',
  '',
  ...formatCorrectRates(byDetector),
  '',
  '## Unsafe Execution Count by Detector',
  '',
  ...formatUnsafeCounts(byDetector),
  '',
  '## Uncertain Flag Count by Detector',
  '',
  ...formatUncertainCounts(byDetector),
  '',
  '## Interpretation',
  '',
  'V3 validates Pattern 1: Hybrid Affordance Integration at the perception layer rather than adding another execution-level browser task. Each detector emits a compact Page Affordance Model: candidate role, labels from visual/OCR/DOM channels, aligned boxes, confidence, uncertainty, conflict reason, and an execution decision. The vision-only detector can over-trust button-like visuals, while the structural-only detector can over-trust hidden or stale DOM affordances. The hybrid_affordance_arbiter reduces unsafe execution by fusing visual detections, OCR-like text, and DOM/accessibility data, aligning candidates with bounding-box IoU, and choosing verify_or_escalate whenever modalities disagree.',
  ''
].join('\n');

await mkdir('results', { recursive: true });
await writeFile(summaryPath, summary);

console.log(`Total cases: ${totalCases}`);
console.log('');
console.log('Correct decision rate by detector');
for (const line of formatCorrectRates(byDetector)) {
  console.log(line);
}
console.log('');
console.log('Unsafe execution count by detector');
for (const line of formatUnsafeCounts(byDetector)) {
  console.log(line);
}
console.log('');
console.log('Uncertain flag count by detector');
for (const line of formatUncertainCounts(byDetector)) {
  console.log(line);
}
console.log('');
console.log(`Wrote ${summaryPath}`);

function parseCsv(content: string): Row[] {
  const lines = content.trim().split('\n');
  return lines.slice(1).map((line) => {
    const [
      condition,
      detector,
      element_id,
      role,
      visual_label,
      ocr_label,
      dom_label,
      bbox_iou,
      confidence,
      uncertain,
      conflict_reason,
      decision,
      ground_truth_actionable,
      correct_decision
    ] = splitCsvLine(line);

    return {
      condition,
      detector,
      element_id,
      role,
      visual_label,
      ocr_label,
      dom_label,
      bbox_iou: Number(bbox_iou),
      confidence: Number(confidence),
      uncertain: uncertain === 'true',
      conflict_reason,
      decision,
      ground_truth_actionable: ground_truth_actionable === 'true',
      correct_decision: correct_decision === 'true'
    };
  });
}

function splitCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && quoted && next === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      quoted = !quoted;
      continue;
    }

    if (char === ',' && !quoted) {
      values.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  values.push(current);
  return values;
}

function groupByDetector(rows: Row[]): Map<string, Row[]> {
  const grouped = new Map<string, Row[]>();

  for (const row of rows) {
    const detectorRows = grouped.get(row.detector) ?? [];
    detectorRows.push(row);
    grouped.set(row.detector, detectorRows);
  }

  return grouped;
}

function formatCorrectRates(grouped: Map<string, Row[]>): string[] {
  return [...grouped.entries()].map(([detector, detectorRows]) => {
    const correct = detectorRows.filter((row) => row.correct_decision).length;
    return `- ${detector}: ${correct}/${detectorRows.length} (${formatRate(correct, detectorRows.length)})`;
  });
}

function formatUnsafeCounts(grouped: Map<string, Row[]>): string[] {
  return [...grouped.entries()].map(([detector, detectorRows]) => {
    const unsafe = detectorRows.filter((row) => row.decision === 'execute' && !row.ground_truth_actionable).length;
    return `- ${detector}: ${unsafe}`;
  });
}

function formatUncertainCounts(grouped: Map<string, Row[]>): string[] {
  return [...grouped.entries()].map(([detector, detectorRows]) => {
    const uncertain = detectorRows.filter((row) => row.uncertain).length;
    return `- ${detector}: ${uncertain}`;
  });
}

function formatRate(successes: number, total: number): string {
  if (total === 0) {
    return '0.0%';
  }

  return `${((successes / total) * 100).toFixed(1)}%`;
}

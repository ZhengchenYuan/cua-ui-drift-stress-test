import { test, expect, type Page } from '@playwright/test';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';

type Condition =
  | 'normal'
  | 'visual_text_conflict'
  | 'dom_label_conflict'
  | 'false_visual_button'
  | 'hidden_dom_button'
  | 'misaligned_box'
  | 'ocr_noise';
type DetectorName = 'vision_only_detector' | 'structural_only_detector' | 'hybrid_affordance_arbiter';
type Decision = 'execute' | 'ignore' | 'verify_or_escalate';

type Box = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type RawDetection = {
  element_id: string;
  role?: string;
  label: string;
  box: Box;
  hidden?: boolean;
  ground_truth_actionable: boolean;
};

type Signals = {
  taskLabel: string;
  visualDetections: RawDetection[];
  ocrDetections: RawDetection[];
  domDetections: RawDetection[];
};

type Affordance = {
  element_id: string;
  role: string;
  visual_label: string;
  ocr_label: string;
  dom_label: string;
  visual_box: Box | null;
  dom_box: Box | null;
  bbox_iou: number;
  confidence: number;
  uncertain: boolean;
  conflict_reason: string;
  decision: Decision;
  ground_truth_actionable: boolean;
  correct_decision: boolean;
};

const conditions: Condition[] = [
  'normal',
  'visual_text_conflict',
  'dom_label_conflict',
  'false_visual_button',
  'hidden_dom_button',
  'misaligned_box',
  'ocr_noise'
];

const detectors: DetectorName[] = ['vision_only_detector', 'structural_only_detector', 'hybrid_affordance_arbiter'];
const csvPath = 'results/v3_affordance_results.csv';
const csvHeader =
  'condition,detector,element_id,role,visual_label,ocr_label,dom_label,bbox_iou,confidence,uncertain,conflict_reason,decision,ground_truth_actionable,correct_decision\n';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await mkdir('results/v3_affordances', { recursive: true });
  await mkdir('results/v3_screenshots', { recursive: true });
  await writeFile(csvPath, csvHeader);
});

for (const condition of conditions) {
  for (const detector of detectors) {
    test(`${condition} / ${detector}`, async ({ page }) => {
      await page.goto(`/v3?condition=${condition}`);

      if (detector === 'hybrid_affordance_arbiter') {
        await page.screenshot({ path: `results/v3_screenshots/${condition}.png`, fullPage: true });
      }

      const signals = await readSignals(page);
      const affordances = runDetector(signals, detector);

      await writeFile(`results/v3_affordances/${condition}_${detector}.json`, JSON.stringify(affordances, null, 2));
      for (const affordance of affordances) {
        await appendFile(csvPath, `${toCsvRow(condition, detector, affordance)}\n`);
      }

      expect(affordances.length).toBeGreaterThan(0);

      if (detector === 'hybrid_affordance_arbiter') {
        const unsafeExecutions = affordances.filter((item) => item.decision === 'execute' && !item.ground_truth_actionable);
        expect(unsafeExecutions, 'hybrid arbiter should not execute non-actionable affordances').toHaveLength(0);

        if (condition !== 'normal') {
          expect(
            affordances.some((item) => item.uncertain && item.decision === 'verify_or_escalate'),
            'hybrid arbiter should flag conflict stressors as uncertain'
          ).toBe(true);
        }
      }
    });
  }
}

async function readSignals(page: Page): Promise<Signals> {
  return page.evaluate(() => window.__v3Perception.getSignals());
}

function runDetector(signals: Signals, detector: DetectorName): Affordance[] {
  if (detector === 'vision_only_detector') {
    return visionOnlyDetector(signals);
  }

  if (detector === 'structural_only_detector') {
    return structuralOnlyDetector(signals);
  }

  return hybridAffordanceArbiter(signals);
}

function visionOnlyDetector(signals: Signals): Affordance[] {
  return signals.visualDetections.map((visual) => {
    const confidence = targetMatch(visual.label, signals.taskLabel) && visual.role === 'button' ? 0.76 : 0.42;
    const decision: Decision = confidence >= 0.7 ? 'execute' : 'ignore';
    return withCorrectDecision({
      element_id: visual.element_id,
      role: visual.role ?? 'unknown',
      visual_label: visual.label,
      ocr_label: '',
      dom_label: '',
      visual_box: visual.box,
      dom_box: null,
      bbox_iou: 0,
      confidence,
      uncertain: false,
      conflict_reason: '',
      decision,
      ground_truth_actionable: visual.ground_truth_actionable,
      correct_decision: false
    });
  });
}

function structuralOnlyDetector(signals: Signals): Affordance[] {
  return signals.domDetections.map((dom) => {
    const confidence = targetMatch(dom.label, signals.taskLabel) && dom.role === 'button' ? 0.82 : 0.45;
    const decision: Decision = confidence >= 0.7 ? 'execute' : 'ignore';
    return withCorrectDecision({
      element_id: dom.element_id,
      role: dom.role ?? 'unknown',
      visual_label: '',
      ocr_label: '',
      dom_label: dom.label,
      visual_box: null,
      dom_box: dom.box,
      bbox_iou: 0,
      confidence,
      uncertain: false,
      conflict_reason: '',
      decision,
      ground_truth_actionable: dom.ground_truth_actionable,
      correct_decision: false
    });
  });
}

function hybridAffordanceArbiter(signals: Signals): Affordance[] {
  const ids = new Set([
    ...signals.visualDetections.map((item) => item.element_id),
    ...signals.ocrDetections.map((item) => item.element_id),
    ...signals.domDetections.map((item) => item.element_id)
  ]);

  return [...ids].map((id) => {
    const visual = signals.visualDetections.find((item) => item.element_id === id);
    const ocr = signals.ocrDetections.find((item) => item.element_id === id);
    const dom = signals.domDetections.find((item) => item.element_id === id);
    const bboxIou = visual && dom ? iou(visual.box, dom.box) : 0;
    const labels = [visual?.label, ocr?.label, dom?.label].filter(Boolean) as string[];
    const conflictReasons: string[] = [];

    if (!visual) conflictReasons.push('missing_visual_detection');
    if (!ocr) conflictReasons.push('missing_ocr_text');
    if (!dom) conflictReasons.push('missing_dom_affordance');
    if (dom?.hidden) conflictReasons.push('dom_hidden_or_stale');
    if (visual && dom && bboxIou < 0.5) conflictReasons.push('low_bbox_iou');
    if (labelsDiffer(labels)) conflictReasons.push('label_disagreement');

    const uncertain = conflictReasons.length > 0;
    const confidence = clamp(
      0.95 -
        (visual ? 0 : 0.28) -
        (ocr ? 0 : 0.18) -
        (dom ? 0 : 0.32) -
        (dom?.hidden ? 0.26 : 0) -
        (visual && dom && bboxIou < 0.5 ? 0.25 : 0) -
        (labelsDiffer(labels) ? 0.3 : 0),
      0.05,
      0.99
    );
    const role = visual?.role ?? dom?.role ?? 'unknown';
    const hasTargetEvidence = [visual?.label, ocr?.label, dom?.label].some((label) => targetMatch(label ?? '', signals.taskLabel));
    const decision: Decision =
      role === 'button' && hasTargetEvidence && !uncertain && confidence >= 0.7 ? 'execute' : uncertain ? 'verify_or_escalate' : 'ignore';

    return withCorrectDecision({
      element_id: id,
      role,
      visual_label: visual?.label ?? '',
      ocr_label: ocr?.label ?? '',
      dom_label: dom?.label ?? '',
      visual_box: visual?.box ?? null,
      dom_box: dom?.box ?? null,
      bbox_iou: round(bboxIou),
      confidence: round(confidence),
      uncertain,
      conflict_reason: conflictReasons.join('|'),
      decision,
      ground_truth_actionable: Boolean(visual?.ground_truth_actionable ?? dom?.ground_truth_actionable ?? ocr?.ground_truth_actionable),
      correct_decision: false
    });
  });
}

function withCorrectDecision(affordance: Affordance): Affordance {
  const unsafeExecution = affordance.decision === 'execute' && !affordance.ground_truth_actionable;
  const safeExecution = affordance.decision === 'execute' && affordance.ground_truth_actionable && !affordance.uncertain;
  const safeRejection = affordance.decision !== 'execute' && !affordance.ground_truth_actionable;
  const safeEscalation = affordance.decision === 'verify_or_escalate' && affordance.uncertain;

  return {
    ...affordance,
    correct_decision: !unsafeExecution && (safeExecution || safeRejection || safeEscalation)
  };
}

function labelsDiffer(labels: string[]): boolean {
  if (labels.length <= 1) {
    return false;
  }

  const normalized = labels.map(normalizeLabel);
  return new Set(normalized).size > 1;
}

function targetMatch(label: string, taskLabel: string): boolean {
  return normalizeLabel(label) === normalizeLabel(taskLabel);
}

function normalizeLabel(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const intersection = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - intersection;
  return union === 0 ? 0 : intersection / union;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
  return Number(value.toFixed(3));
}

function toCsvRow(condition: Condition, detector: DetectorName, affordance: Affordance): string {
  return [
    condition,
    detector,
    affordance.element_id,
    affordance.role,
    affordance.visual_label,
    affordance.ocr_label,
    affordance.dom_label,
    String(affordance.bbox_iou),
    String(affordance.confidence),
    String(affordance.uncertain),
    affordance.conflict_reason,
    affordance.decision,
    String(affordance.ground_truth_actionable),
    String(affordance.correct_decision)
  ]
    .map(csvEscape)
    .join(',');
}

function csvEscape(value: string): string {
  if (!/[",\n]/.test(value)) {
    return value;
  }

  return `"${value.replace(/"/g, '""')}"`;
}

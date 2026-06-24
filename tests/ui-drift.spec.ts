import { test, expect, type Page } from '@playwright/test';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';

type Condition = 'normal' | 'position_drift' | 'selector_drift' | 'label_drift' | 'popup_obstruction';
type StrategyName = 'structural_only' | 'text_based' | 'hybrid_fallback';
type FailureReason =
  | ''
  | 'selector_not_found'
  | 'text_locator_not_found'
  | 'popup_blocked_click'
  | 'success_message_not_found'
  | 'unexpected_error';

type RunResult = {
  condition: Condition;
  strategy: StrategyName;
  task_success: boolean;
  steps: number;
  fallback_triggered: boolean;
  failure_reason: FailureReason;
};

const conditions: Condition[] = [
  'normal',
  'position_drift',
  'selector_drift',
  'label_drift',
  'popup_obstruction'
];

const strategies: StrategyName[] = ['structural_only', 'text_based', 'hybrid_fallback'];
const csvPath = 'results/results.csv';
const expectedSuccess: Record<Condition, Record<StrategyName, boolean>> = {
  normal: {
    structural_only: true,
    text_based: true,
    hybrid_fallback: true
  },
  position_drift: {
    structural_only: true,
    text_based: true,
    hybrid_fallback: true
  },
  selector_drift: {
    structural_only: false,
    text_based: true,
    hybrid_fallback: true
  },
  label_drift: {
    structural_only: true,
    text_based: false,
    hybrid_fallback: true
  },
  popup_obstruction: {
    structural_only: false,
    text_based: false,
    hybrid_fallback: true
  }
};

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await mkdir('results', { recursive: true });
  await mkdir('screenshots', { recursive: true });
  await writeFile(csvPath, 'condition,strategy,task_success,steps,fallback_triggered,failure_reason\n');
});

for (const condition of conditions) {
  for (const strategy of strategies) {
    test(`${condition} / ${strategy}`, async ({ page }) => {
      await page.goto(`/?condition=${condition}`);

      const result = await runStrategy(page, condition, strategy);
      await appendResult(result);

      if (!result.task_success) {
        await page.screenshot({ path: `screenshots/${condition}_${strategy}_failure.png`, fullPage: true });
      }

      expect(result.task_success, result.failure_reason || 'expected result').toBe(expectedSuccess[condition][strategy]);
    });
  }
}

async function runStrategy(page: Page, condition: Condition, strategy: StrategyName): Promise<RunResult> {
  if (strategy === 'structural_only') {
    return structuralOnly(page, condition);
  }

  if (strategy === 'text_based') {
    return textBased(page, condition);
  }

  return hybridFallback(page, condition);
}

async function fillForm(page: Page): Promise<number> {
  await page.locator('#name-input').fill('Ada Lovelace');
  await page.locator('#email-input').fill('ada@example.com');
  return 2;
}

async function structuralOnly(page: Page, condition: Condition): Promise<RunResult> {
  const result = baseResult(condition, 'structural_only');
  result.steps += await fillForm(page);

  const button = page.locator('#submit-button');
  if ((await button.count()) === 0) {
    return fail(result, 'selector_not_found');
  }

  try {
    result.steps += 1;
    await button.click({ timeout: 900 });
  } catch {
    return fail(result, 'popup_blocked_click');
  }

  return verifySuccess(page, result);
}

async function textBased(page: Page, condition: Condition): Promise<RunResult> {
  const result = baseResult(condition, 'text_based');
  result.steps += await fillForm(page);

  const button = page.getByRole('button', { name: 'Submit', exact: true });
  if ((await button.count()) === 0) {
    return fail(result, 'text_locator_not_found');
  }

  try {
    result.steps += 1;
    await button.click({ timeout: 900 });
  } catch {
    return fail(result, 'popup_blocked_click');
  }

  return verifySuccess(page, result);
}

async function hybridFallback(page: Page, condition: Condition): Promise<RunResult> {
  const result = baseResult(condition, 'hybrid_fallback');
  result.steps += await fillForm(page);

  const firstTarget = await findHybridTarget(page, result);
  if (!firstTarget) {
    return fail(result, 'text_locator_not_found');
  }

  const firstClick = await tryClick(firstTarget, result);
  if (!firstClick) {
    const modal = page.getByRole('dialog');
    if ((await modal.count()) === 0 || !(await modal.first().isVisible())) {
      return fail(result, 'popup_blocked_click');
    }

    result.fallback_triggered = true;
    result.steps += 1;
    await page.getByRole('button', { name: 'Close', exact: true }).click();

    const retryTarget = await findHybridTarget(page, result);
    if (!retryTarget) {
      return fail(result, 'text_locator_not_found');
    }

    const retryClick = await tryClick(retryTarget, result);
    if (!retryClick) {
      return fail(result, 'popup_blocked_click');
    }
  }

  return verifySuccess(page, result);
}

async function findHybridTarget(page: Page, result: RunResult) {
  const structural = page.locator('#submit-button');
  if ((await structural.count()) > 0) {
    return structural;
  }

  result.fallback_triggered = true;
  result.steps += 1;

  const submit = page.getByRole('button', { name: 'Submit', exact: true });
  if ((await submit.count()) > 0) {
    return submit;
  }

  result.steps += 1;
  const send = page.getByRole('button', { name: 'Send', exact: true });
  if ((await send.count()) > 0) {
    return send;
  }

  return null;
}

async function tryClick(locator: ReturnType<Page['locator']>, result: RunResult): Promise<boolean> {
  try {
    result.steps += 1;
    await locator.click({ timeout: 900 });
    return true;
  } catch {
    return false;
  }
}

async function verifySuccess(page: Page, result: RunResult): Promise<RunResult> {
  result.steps += 1;
  const success = page.getByText('Submission successful.', { exact: true });

  if (await success.isVisible({ timeout: 900 }).catch(() => false)) {
    result.task_success = true;
    return result;
  }

  return fail(result, 'success_message_not_found');
}

function baseResult(condition: Condition, strategy: StrategyName): RunResult {
  return {
    condition,
    strategy,
    task_success: false,
    steps: 0,
    fallback_triggered: false,
    failure_reason: ''
  };
}

function fail(result: RunResult, reason: FailureReason): RunResult {
  result.failure_reason = reason;
  return result;
}

async function appendResult(result: RunResult): Promise<void> {
  const row = [
    result.condition,
    result.strategy,
    String(result.task_success),
    String(result.steps),
    String(result.fallback_triggered),
    result.failure_reason
  ].join(',');

  await appendFile(csvPath, `${row}\n`);
}

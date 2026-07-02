import { test, expect, type Locator, type Page } from '@playwright/test';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';

type Condition =
  | 'normal'
  | 'selector_drift'
  | 'label_drift'
  | 'layout_drift'
  | 'popup_obstruction'
  | 'ambiguous_buttons'
  | 'dynamic_delay';
type AgentName = 'structural_agent' | 'semantic_text_agent' | 'hybrid_resilient_agent';
type FailureReason =
  | ''
  | 'selector_not_found'
  | 'semantic_locator_not_found'
  | 'ambiguous_action'
  | 'popup_blocked_click'
  | 'verification_failed'
  | 'success_message_not_found'
  | 'unexpected_error';

type TraceEntry = {
  step: number;
  action: string;
  target: string;
  status: 'ok' | 'failed' | 'fallback' | 'recovered' | 'verify';
  detail?: string;
};

type AgentResult = {
  condition: Condition;
  agent: AgentName;
  task_success: boolean;
  steps: number;
  fallbacks: number;
  recoveries: number;
  verification_checks: number;
  failure_reason: FailureReason;
  trace_file: string;
  screenshot_file: string;
  trace: TraceEntry[];
};

const conditions: Condition[] = [
  'normal',
  'selector_drift',
  'label_drift',
  'layout_drift',
  'popup_obstruction',
  'ambiguous_buttons',
  'dynamic_delay'
];

const agents: AgentName[] = ['structural_agent', 'semantic_text_agent', 'hybrid_resilient_agent'];
const csvPath = 'results/v2_results.csv';

const expectedSuccess: Record<Condition, Record<AgentName, boolean>> = {
  normal: {
    structural_agent: true,
    semantic_text_agent: true,
    hybrid_resilient_agent: true
  },
  selector_drift: {
    structural_agent: false,
    semantic_text_agent: true,
    hybrid_resilient_agent: true
  },
  label_drift: {
    structural_agent: true,
    semantic_text_agent: false,
    hybrid_resilient_agent: true
  },
  layout_drift: {
    structural_agent: true,
    semantic_text_agent: true,
    hybrid_resilient_agent: true
  },
  popup_obstruction: {
    structural_agent: false,
    semantic_text_agent: false,
    hybrid_resilient_agent: true
  },
  ambiguous_buttons: {
    structural_agent: true,
    semantic_text_agent: false,
    hybrid_resilient_agent: true
  },
  dynamic_delay: {
    structural_agent: true,
    semantic_text_agent: true,
    hybrid_resilient_agent: true
  }
};

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await mkdir('results/traces', { recursive: true });
  await mkdir('results/screenshots', { recursive: true });
  await writeFile(
    csvPath,
    'condition,agent,task_success,steps,fallbacks,recoveries,verification_checks,failure_reason,trace_file,screenshot_file\n'
  );
});

for (const condition of conditions) {
  for (const agent of agents) {
    test(`${condition} / ${agent}`, async ({ page }) => {
      await page.goto(`/v2?condition=${condition}`);

      const result = await runAgent(page, condition, agent);
      result.trace_file = `results/traces/${condition}_${agent}.json`;
      await writeFile(result.trace_file, JSON.stringify(result.trace, null, 2));

      if (!result.task_success || result.recoveries > 0) {
        result.screenshot_file = `results/screenshots/${condition}_${agent}.png`;
        await page.screenshot({ path: result.screenshot_file, fullPage: true });
      }

      await appendResult(result);
      expect(result.task_success, result.failure_reason || 'expected result').toBe(expectedSuccess[condition][agent]);
    });
  }
}

async function runAgent(page: Page, condition: Condition, agent: AgentName): Promise<AgentResult> {
  if (agent === 'structural_agent') {
    return structuralAgent(page, condition);
  }

  if (agent === 'semantic_text_agent') {
    return semanticTextAgent(page, condition);
  }

  return hybridResilientAgent(page, condition);
}

async function structuralAgent(page: Page, condition: Condition): Promise<AgentResult> {
  const result = baseResult(condition, 'structural_agent');
  const selectorFailure = condition === 'popup_obstruction' ? 'popup_blocked_click' : 'selector_not_found';

  if (!(await fillBySelector(page, result, '#name-input', 'Ada Lovelace'))) return fail(result, selectorFailure);
  if (!(await fillBySelector(page, result, '#email-input', 'ada@example.com'))) return fail(result, selectorFailure);
  if (!(await selectBySelector(page, result, '#role-select', 'researcher'))) return fail(result, selectorFailure);
  if (!(await checkBySelector(page, result, '#newsletter-checkbox'))) return fail(result, selectorFailure);
  if (!(await checkBySelector(page, result, '#notify-email'))) return fail(result, selectorFailure);

  if (!(await clickLocator(page.locator('#submit-button-v2'), result, '#submit-button-v2'))) {
    return fail(result, 'popup_blocked_click');
  }

  return verifyFinalState(page, result, {
    name: page.locator('#name-input'),
    email: page.locator('#email-input'),
    role: page.locator('#role-select'),
    newsletter: page.locator('#newsletter-checkbox'),
    notifyEmail: page.locator('#notify-email')
  });
}

async function semanticTextAgent(page: Page, condition: Condition): Promise<AgentResult> {
  const result = baseResult(condition, 'semantic_text_agent');
  const semanticFailure = condition === 'popup_obstruction' ? 'popup_blocked_click' : 'semantic_locator_not_found';

  if (!(await fillByLabel(page, result, 'Name', 'Ada Lovelace'))) return fail(result, semanticFailure);
  if (!(await fillTextboxByName(page, result, 'Email', 'ada@example.com'))) return fail(result, semanticFailure);
  if (!(await selectByLabel(page, result, 'Role', 'researcher'))) return fail(result, semanticFailure);
  if (!(await checkByLabel(page, result, 'Newsletter'))) return fail(result, semanticFailure);
  if (!(await checkRadioByName(page, result, 'Email'))) return fail(result, semanticFailure);

  const actionButtons = page.getByRole('button', { name: /^(Save Draft|Submit|Create Account)$/ });
  await actionButtons.first().waitFor({ state: 'visible', timeout: 1000 }).catch(() => undefined);
  const buttonCount = await actionButtons.count();
  if (buttonCount !== 1) {
    record(result, 'choose_action', 'button text', 'failed', `matched ${buttonCount} buttons`);
    return fail(result, buttonCount === 0 ? 'semantic_locator_not_found' : 'ambiguous_action');
  }

  if (!(await clickLocator(actionButtons.first(), result, 'unique visible action'))) {
    return fail(result, 'popup_blocked_click');
  }

  return verifyFinalState(page, result, {
    name: page.getByLabel('Name', { exact: true }),
    email: page.getByRole('textbox', { name: 'Email', exact: true }),
    role: page.getByLabel('Role', { exact: true }),
    newsletter: page.getByLabel('Newsletter', { exact: true }),
    notifyEmail: page.getByRole('radio', { name: 'Email', exact: true })
  });
}

async function hybridResilientAgent(page: Page, condition: Condition): Promise<AgentResult> {
  const result = baseResult(condition, 'hybrid_resilient_agent');

  const name = await fillHybrid(page, result, '#name-input', ['Name'], 'Ada Lovelace');
  if (!name) return fail(result, 'semantic_locator_not_found');

  const email = await fillHybrid(page, result, '#email-input', ['Email', 'Contact Email'], 'ada@example.com');
  if (!email) return fail(result, 'semantic_locator_not_found');

  const role = await selectHybrid(page, result, '#role-select', ['Role'], 'researcher');
  if (!role) return fail(result, 'semantic_locator_not_found');

  const newsletter = await checkHybrid(page, result, '#newsletter-checkbox', ['Newsletter', 'Updates']);
  if (!newsletter) return fail(result, 'semantic_locator_not_found');

  const notifyEmail = await checkHybrid(page, result, '#notify-email', ['Email']);
  if (!notifyEmail) return fail(result, 'semantic_locator_not_found');

  const submit = await findHybridButton(page, result);
  if (!submit) return fail(result, 'semantic_locator_not_found');

  if (!(await clickLocator(submit, result, 'submit action'))) {
    const dialog = page.getByRole('dialog');
    if ((await dialog.count()) === 0 || !(await dialog.first().isVisible())) {
      return fail(result, 'popup_blocked_click');
    }

    result.recoveries += 1;
    record(result, 'recover', 'visible dialog', 'recovered', 'closed blocking overlay');
    await page.getByRole('button', { name: 'Close', exact: true }).click();

    const retrySubmit = await findHybridButton(page, result);
    if (!retrySubmit || !(await clickLocator(retrySubmit, result, 'submit action retry'))) {
      return fail(result, 'popup_blocked_click');
    }
  }

  return verifyFinalState(page, result, {
    name,
    email,
    role,
    newsletter,
    notifyEmail
  });
}

async function fillBySelector(page: Page, result: AgentResult, selector: string, value: string): Promise<boolean> {
  const locator = page.locator(selector);
  try {
    await locator.fill(value, { timeout: 800 });
    record(result, 'fill', selector, 'ok');
    return true;
  } catch {
    record(result, 'fill', selector, 'failed');
    return false;
  }
}

async function selectBySelector(page: Page, result: AgentResult, selector: string, value: string): Promise<boolean> {
  const locator = page.locator(selector);
  try {
    await locator.selectOption(value, { timeout: 800 });
    record(result, 'select', selector, 'ok');
    return true;
  } catch {
    record(result, 'select', selector, 'failed');
    return false;
  }
}

async function checkBySelector(page: Page, result: AgentResult, selector: string): Promise<boolean> {
  const locator = page.locator(selector);
  try {
    await locator.check({ timeout: 800 });
    record(result, 'check', selector, 'ok');
    return true;
  } catch {
    record(result, 'check', selector, 'failed');
    return false;
  }
}

async function fillByLabel(page: Page, result: AgentResult, label: string, value: string): Promise<boolean> {
  try {
    await page.getByLabel(label, { exact: true }).fill(value, { timeout: 800 });
    record(result, 'fill', `label:${label}`, 'ok');
    return true;
  } catch {
    record(result, 'fill', `label:${label}`, 'failed');
    return false;
  }
}

async function fillTextboxByName(page: Page, result: AgentResult, label: string, value: string): Promise<boolean> {
  try {
    await page.getByRole('textbox', { name: label, exact: true }).fill(value, { timeout: 800 });
    record(result, 'fill', `textbox:${label}`, 'ok');
    return true;
  } catch {
    record(result, 'fill', `textbox:${label}`, 'failed');
    return false;
  }
}

async function selectByLabel(page: Page, result: AgentResult, label: string, value: string): Promise<boolean> {
  try {
    await page.getByLabel(label, { exact: true }).selectOption(value, { timeout: 800 });
    record(result, 'select', `label:${label}`, 'ok');
    return true;
  } catch {
    record(result, 'select', `label:${label}`, 'failed');
    return false;
  }
}

async function checkByLabel(page: Page, result: AgentResult, label: string): Promise<boolean> {
  try {
    await page.getByLabel(label, { exact: true }).check({ timeout: 800 });
    record(result, 'check', `label:${label}`, 'ok');
    return true;
  } catch {
    record(result, 'check', `label:${label}`, 'failed');
    return false;
  }
}

async function checkRadioByName(page: Page, result: AgentResult, label: string): Promise<boolean> {
  try {
    await page.getByRole('radio', { name: label, exact: true }).check({ timeout: 800 });
    record(result, 'check', `radio:${label}`, 'ok');
    return true;
  } catch {
    record(result, 'check', `radio:${label}`, 'failed');
    return false;
  }
}

async function fillHybrid(page: Page, result: AgentResult, selector: string, labels: string[], value: string): Promise<Locator | null> {
  const structural = page.locator(selector);
  if ((await structural.count()) > 0 && (await fillExisting(structural, result, selector, value))) {
    return structural;
  }

  result.fallbacks += 1;
  record(result, 'fallback', `${selector} -> labels`, 'fallback', labels.join(' / '));

  for (const label of labels) {
    const locator = selector.includes('email') ? page.getByRole('textbox', { name: label, exact: true }) : page.getByLabel(label, { exact: true });
    if ((await locator.count()) > 0 && (await fillExisting(locator, result, `label:${label}`, value))) {
      return locator;
    }
  }

  return null;
}

async function selectHybrid(page: Page, result: AgentResult, selector: string, labels: string[], value: string): Promise<Locator | null> {
  const structural = page.locator(selector);
  if ((await structural.count()) > 0) {
    try {
      await structural.selectOption(value, { timeout: 800 });
      record(result, 'select', selector, 'ok');
      return structural;
    } catch {
      record(result, 'select', selector, 'failed');
    }
  }

  result.fallbacks += 1;
  record(result, 'fallback', `${selector} -> labels`, 'fallback', labels.join(' / '));

  for (const label of labels) {
    const locator = selector.includes('notify') ? page.getByRole('radio', { name: label, exact: true }) : page.getByLabel(label, { exact: true });
    const target = selector.includes('notify') ? `radio:${label}` : `label:${label}`;
    if ((await locator.count()) > 0) {
      try {
        await locator.selectOption(value, { timeout: 800 });
        record(result, 'select', target, 'ok');
        return locator;
      } catch {
        record(result, 'select', target, 'failed');
      }
    }
  }

  return null;
}

async function checkHybrid(page: Page, result: AgentResult, selector: string, labels: string[]): Promise<Locator | null> {
  const structural = page.locator(selector);
  if ((await structural.count()) > 0) {
    try {
      await structural.check({ timeout: 800 });
      record(result, 'check', selector, 'ok');
      return structural;
    } catch {
      record(result, 'check', selector, 'failed');
      if (await recoverVisibleDialog(page, result, `blocked ${selector}`)) {
        try {
          await structural.check({ timeout: 800 });
          record(result, 'check', selector, 'ok', 'retry after overlay recovery');
          return structural;
        } catch {
          record(result, 'check', selector, 'failed', 'retry after overlay recovery');
        }
      }
    }
  }

  result.fallbacks += 1;
  record(result, 'fallback', `${selector} -> labels`, 'fallback', labels.join(' / '));

  for (const label of labels) {
    const locator = selector.includes('notify') ? page.getByRole('radio', { name: label, exact: true }) : page.getByLabel(label, { exact: true });
    const target = selector.includes('notify') ? `radio:${label}` : `label:${label}`;
    if ((await locator.count()) > 0) {
      try {
        await locator.check({ timeout: 800 });
        record(result, 'check', target, 'ok');
        return locator;
      } catch {
        record(result, 'check', target, 'failed');
      }
    }
  }

  return null;
}

async function fillExisting(locator: Locator, result: AgentResult, target: string, value: string): Promise<boolean> {
  try {
    await locator.fill(value, { timeout: 800 });
    record(result, 'fill', target, 'ok');
    return true;
  } catch {
    record(result, 'fill', target, 'failed');
    return false;
  }
}

async function findHybridButton(page: Page, result: AgentResult): Promise<Locator | null> {
  const structural = page.locator('#submit-button-v2');
  if ((await structural.count()) > 0) {
    return structural;
  }

  result.fallbacks += 1;
  record(result, 'fallback', '#submit-button-v2 -> button labels', 'fallback', 'Submit / Create Account');

  for (const label of ['Submit', 'Create Account']) {
    const button = page.getByRole('button', { name: label, exact: true });
    if ((await button.count()) > 0) {
      return button;
    }
  }

  return null;
}

async function recoverVisibleDialog(page: Page, result: AgentResult, detail: string): Promise<boolean> {
  const dialog = page.getByRole('dialog');
  if ((await dialog.count()) === 0 || !(await dialog.first().isVisible())) {
    return false;
  }

  result.recoveries += 1;
  record(result, 'recover', 'visible dialog', 'recovered', detail);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  return true;
}

async function clickLocator(locator: Locator, result: AgentResult, target: string): Promise<boolean> {
  try {
    await locator.click({ timeout: 1200 });
    record(result, 'click', target, 'ok');
    return true;
  } catch {
    record(result, 'click', target, 'failed');
    return false;
  }
}

async function verifyFinalState(
  page: Page,
  result: AgentResult,
  locators: { name: Locator; email: Locator; role: Locator; newsletter: Locator; notifyEmail: Locator }
): Promise<AgentResult> {
  const checks = [
    ['name', async () => (await locators.name.inputValue()) === 'Ada Lovelace'],
    ['email', async () => (await locators.email.inputValue()) === 'ada@example.com'],
    ['role', async () => (await locators.role.inputValue()) === 'researcher'],
    ['newsletter', async () => await locators.newsletter.isChecked()],
    ['notification_email', async () => await locators.notifyEmail.isChecked()],
    ['success_message', async () => await page.getByText('Registration complete.', { exact: true }).isVisible({ timeout: 1000 })]
  ] as const;

  for (const [target, check] of checks) {
    result.verification_checks += 1;
    try {
      if (!(await check())) {
        record(result, 'verify', target, 'verify', 'failed');
        return fail(result, target === 'success_message' ? 'success_message_not_found' : 'verification_failed');
      }
      record(result, 'verify', target, 'verify', 'ok');
    } catch {
      record(result, 'verify', target, 'verify', 'failed');
      return fail(result, target === 'success_message' ? 'success_message_not_found' : 'verification_failed');
    }
  }

  result.task_success = true;
  return result;
}

function baseResult(condition: Condition, agent: AgentName): AgentResult {
  return {
    condition,
    agent,
    task_success: false,
    steps: 0,
    fallbacks: 0,
    recoveries: 0,
    verification_checks: 0,
    failure_reason: '',
    trace_file: '',
    screenshot_file: '',
    trace: []
  };
}

function record(
  result: AgentResult,
  action: string,
  target: string,
  status: TraceEntry['status'],
  detail?: string
): void {
  result.steps += 1;
  result.trace.push({
    step: result.steps,
    action,
    target,
    status,
    detail
  });
}

function fail(result: AgentResult, reason: FailureReason): AgentResult {
  result.failure_reason = reason;
  return result;
}

async function appendResult(result: AgentResult): Promise<void> {
  const row = [
    result.condition,
    result.agent,
    String(result.task_success),
    String(result.steps),
    String(result.fallbacks),
    String(result.recoveries),
    String(result.verification_checks),
    result.failure_reason,
    result.trace_file,
    result.screenshot_file
  ].join(',');

  await appendFile(csvPath, `${row}\n`);
}

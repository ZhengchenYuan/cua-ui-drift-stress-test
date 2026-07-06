# UI Drift Stress Test for Resilient Computer-Use Agents

This repository contains lightweight, local proof-of-concept experiments for comparing simple computer-use agent strategies under controlled UI drift conditions.

It is not a full computer-use agent. It does not call an LLM, use external APIs, train a model, or require a GPU. The goal is to isolate a small resilience gap: strategies that depend on only one representation of an interface can break when the UI changes in ways that a human would still find obvious.

## Motivation

Computer-use agents often need to operate through web interfaces that change over time. A button might move, a selector might be renamed, visible text might change, or a popup might block a target. This project creates a deterministic local setting where those changes can be reproduced and measured.

## Research Context

The experiment connects to the seminar topic "Hierarchical Hybrid Architectures for Resilient Computer-Use Agents." It illustrates a resilience gap found in the mapping study: structural-only and text-only interaction policies can be brittle when UI representations drift. A hybrid policy that combines structural access, text fallback, obstruction handling, and task-level verification can recover from more cases.

## Experiment Versions

- V1 is a controlled UI drift strategy test. It uses a tiny contact form and one-shot deterministic strategies to show how structural, text-based, and hybrid fallbacks behave under simple drift.
- V2 is a mini browser-agent loop stress test. It uses a richer registration/preferences form, deterministic observe-act-verify policies, per-step traces, fallbacks, recoveries, and verification counts.
- V3 is a Pattern 1 Hybrid Affordance Integration validation. It does not execute a browser task; it validates perception-level fusion before execution by comparing vision-like detections, OCR-like text, and DOM/accessibility data.

All versions are local and reproducible. None uses external websites, API keys, GPUs, LLM calls, or model training.

## V1 Experiment Design

The local page exposes one simple form:

- Name input
- Email input
- Submit or Send button
- Success message after successful submission

The UI condition is selected with a query parameter:

```text
http://localhost:3000/?condition=normal
http://localhost:3000/?condition=position_drift
http://localhost:3000/?condition=selector_drift
http://localhost:3000/?condition=label_drift
http://localhost:3000/?condition=popup_obstruction
```

For each condition, three strategies attempt the same task once. The full experiment produces 15 runs.

## V1 UI Conditions

- `normal`: Stable button id `submit-button`, visible text `Submit`, no obstruction.
- `position_drift`: Same id and text, but the button is moved to a different visual position.
- `selector_drift`: Button id changes from `submit-button` to `send-button`, while text remains `Submit`.
- `label_drift`: Button id remains `submit-button`, while visible text changes from `Submit` to `Send`.
- `popup_obstruction`: Button id and text are stable, but a modal blocks the button until closed.

## V1 Agent Strategies

- `structural_only`: Fills the form with stable input selectors and clicks `#submit-button`. It does not use fallback and does not close popups.
- `text_based`: Fills the form and clicks a button by accessible role/name using the visible label `Submit`. It does not use the submit id and does not close popups.
- `hybrid_fallback`: Tries `#submit-button`, falls back to role/name search when needed, tries the synonym `Send`, closes a visible modal if a click is blocked, then retries and verifies success.

## V1 Metrics

Every run writes one row to `results/results.csv` with these columns:

```csv
condition,strategy,task_success,steps,fallback_triggered,failure_reason
```

The summary script writes `results/summary.md` with:

- Total runs
- Total successes
- Success rate by strategy
- Success rate by condition
- Number of fallback-triggered runs
- A short interpretation

Failed runs save screenshots under `screenshots/{condition}_{strategy}_failure.png`.

## V2 Mini Browser-Agent Loop

The V2 page is available at:

```text
http://localhost:3000/v2?condition=normal
```

The V2 task requires each deterministic agent to:

- Fill Name.
- Fill Email.
- Select Role = Researcher.
- Check Newsletter.
- Select Notification = Email.
- Submit the form.
- Verify a success message.

V2 supports these conditions:

- `normal`: Stable labels, IDs, layout, and submit behavior.
- `selector_drift`: Field and button IDs change.
- `label_drift`: Visible labels change, such as `Email` to `Contact Email` and `Submit` to `Create Account`.
- `layout_drift`: Form sections reorder visually.
- `popup_obstruction`: A local overlay blocks the submit button.
- `ambiguous_buttons`: `Save Draft` and the final submit action both appear.
- `dynamic_delay`: The submit button is initially disabled and becomes available after required fields are complete.

V2 implements three deterministic browser-agent policies:

- `structural_agent`: Uses fixed DOM selectors and direct verification. It is expected to fail under selector drift and popup obstruction.
- `semantic_text_agent`: Uses accessible labels, visible text, and role-based locators without fixed IDs. It is expected to handle selector drift but fail under label drift, popup obstruction, and ambiguous actions.
- `hybrid_resilient_agent`: Uses an observe-act-verify loop. It tries structural selectors first, falls back to accessible labels and visible text, uses a small synonym map, closes overlays, retries blocked actions, verifies important field state, and records fallback and recovery steps.

V2 writes:

- `results/v2_results.csv`
- `results/v2_summary.md`
- `results/traces/*.json`
- `results/screenshots/*.png` for failures or recoveries

## V3 Hybrid Affordance Integration Validation

The V3 page is available at:

```text
http://localhost:3000/v3?condition=normal
```

V3 validates perception fusion before execution. It is based on Pattern 1: Hybrid Affordance Integration and aligns its output with a Page Affordance Model: a compact, task-relevant representation of candidate UI affordances distilled from visual, OCR-like, and structural DOM data.

V3 supports these controlled perception stress conditions:

- `normal`: Visual, OCR-like, and DOM/accessibility labels agree.
- `visual_text_conflict`: A button-like visual says `Submit`, but OCR-like text and DOM label indicate a destructive `Delete` action.
- `dom_label_conflict`: Visual and OCR-like text say `Submit`, while the DOM/accessibility label is stale.
- `false_visual_button`: A badge looks like a `Submit` button but has no actionable DOM affordance.
- `hidden_dom_button`: A stale hidden DOM button still advertises `Submit` without a visible target.
- `misaligned_box`: Labels agree, but visual and DOM boxes have low IoU.
- `ocr_noise`: Visual and DOM labels agree, but OCR-like text is noisy.

V3 implements three deterministic perception detectors/arbiters:

- `vision_only_detector`: Uses only lightweight visual-like detections and may over-trust button-like shapes.
- `structural_only_detector`: Uses only DOM/accessibility-style data and may over-trust hidden or stale elements.
- `hybrid_affordance_arbiter`: Fuses visual-like detections, OCR-like text, and DOM/accessibility data. It aligns candidates by bounding-box IoU, compares labels across modalities, assigns confidence, marks conflicts as uncertain, and chooses `verify_or_escalate` instead of blind execution when modalities disagree.

V3 writes:

- `results/v3_affordance_results.csv`
- `results/v3_affordance_summary.md`
- `results/v3_affordances/*.json`
- `results/v3_screenshots/*.png`

## Setup

Install dependencies:

```bash
npm install
```

Install Playwright's browser binaries if your machine does not already have them:

```bash
npx playwright install
```

## Run

Run the full experiment:

```bash
npm run experiment
```

This runs V1 using Playwright's `webServer` configuration to start the local server, writes `results/results.csv`, and regenerates `results/summary.md`.

Run the V2 browser-agent loop experiment:

```bash
npm run experiment:v2
```

This writes `results/v2_results.csv`, `results/v2_summary.md`, JSON traces, and screenshots for failures or recovery cases.

Run the V3 perception-fusion validation:

```bash
npm run experiment:v3
```

This writes Page Affordance Model JSON files, `results/v3_affordance_results.csv`, `results/v3_affordance_summary.md`, and representative screenshots.

You can also run the pieces separately:

```bash
npm run start
npm run test:v1
npm run test:v2
npm run test:v3
npm run summarize
npm run summarize:v2
npm run summarize:v3
```

## Interpreting Results

Expected V1 qualitative behavior:

- `structural_only` succeeds when the DOM selector is stable, including position and label drift, but fails when the selector changes and when a popup blocks the click.
- `text_based` is robust to selector drift, but fails when the visible label changes away from `Submit` and when a popup blocks the click.
- `hybrid_fallback` is the most robust because it combines structural access, text fallback, synonym fallback, popup handling, and success verification.

Expected V2 qualitative behavior:

- `structural_agent` should remain efficient under stable selectors and visual layout changes, but fail when IDs drift or an overlay blocks its direct click.
- `semantic_text_agent` should handle selector drift, but fail when labels change, when an overlay blocks the action, or when visible actions become ambiguous.
- `hybrid_resilient_agent` should be the most robust because it combines structural attempts, semantic fallbacks, synonym handling, popup recovery, retries, and state verification.

Expected V3 qualitative behavior:

- `vision_only_detector` should be vulnerable to false visual buttons and visual/text conflicts.
- `structural_only_detector` should be vulnerable to hidden or stale DOM actions.
- `hybrid_affordance_arbiter` should reduce unsafe execution by lowering confidence and setting `uncertain=true` under label, visibility, and box-alignment conflicts. Under uncertainty, its decision should be `verify_or_escalate`, not `execute`.

## Limitations

This is a controlled proof-of-concept, not a general benchmark. It uses small local forms and synthetic perception stressors, one run per condition and strategy, and hand-written deterministic policies. It does not model learning, long-horizon planning, realistic web application complexity, or LLM-based reasoning. Its purpose is to make specific resilience and perception-fusion patterns easy to reproduce locally.

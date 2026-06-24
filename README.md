# UI Drift Stress Test for Resilient Computer-Use Agents

This repository contains a lightweight, local proof-of-concept experiment for comparing simple computer-use agent strategies under controlled UI drift conditions.

It is not a full computer-use agent. It does not call an LLM, use external APIs, train a model, or require a GPU. The goal is to isolate a small resilience gap: strategies that depend on only one representation of an interface can break when the UI changes in ways that a human would still find obvious.

## Motivation

Computer-use agents often need to operate through web interfaces that change over time. A button might move, a selector might be renamed, visible text might change, or a popup might block a target. This project creates a deterministic local setting where those changes can be reproduced and measured.

## Research Context

The experiment connects to the seminar topic "Hierarchical Hybrid Architectures for Resilient Computer-Use Agents." It illustrates a resilience gap found in the mapping study: structural-only and text-only interaction policies can be brittle when UI representations drift. A hybrid policy that combines structural access, text fallback, obstruction handling, and task-level verification can recover from more cases.

## Experiment Design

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

## UI Conditions

- `normal`: Stable button id `submit-button`, visible text `Submit`, no obstruction.
- `position_drift`: Same id and text, but the button is moved to a different visual position.
- `selector_drift`: Button id changes from `submit-button` to `send-button`, while text remains `Submit`.
- `label_drift`: Button id remains `submit-button`, while visible text changes from `Submit` to `Send`.
- `popup_obstruction`: Button id and text are stable, but a modal blocks the button until closed.

## Agent Strategies

- `structural_only`: Fills the form with stable input selectors and clicks `#submit-button`. It does not use fallback and does not close popups.
- `text_based`: Fills the form and clicks a button by accessible role/name using the visible label `Submit`. It does not use the submit id and does not close popups.
- `hybrid_fallback`: Tries `#submit-button`, falls back to role/name search when needed, tries the synonym `Send`, closes a visible modal if a click is blocked, then retries and verifies success.

## Metrics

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

This uses Playwright's `webServer` configuration to start the local server, runs the tests, writes `results/results.csv`, and regenerates `results/summary.md`.

You can also run the pieces separately:

```bash
npm run start
npm run test
npm run summarize
```

## Interpreting Results

Expected qualitative behavior:

- `structural_only` succeeds when the DOM selector is stable, including position and label drift, but fails when the selector changes and when a popup blocks the click.
- `text_based` is robust to selector drift, but fails when the visible label changes away from `Submit` and when a popup blocks the click.
- `hybrid_fallback` is the most robust because it combines structural access, text fallback, synonym fallback, popup handling, and success verification.

## Limitations

This is a controlled proof-of-concept, not a general benchmark. It uses one tiny form, one run per condition and strategy, and hand-written strategies. It does not model perception, planning, learning, multi-step recovery, or realistic web application complexity. Its purpose is to make a specific resilience pattern easy to reproduce locally.

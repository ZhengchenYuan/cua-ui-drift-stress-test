# UI Drift Stress Test for Resilient Computer-Use Agents

Lightweight local proof-of-concept for the seminar project
"Hierarchical Hybrid Architectures for Resilient Computer-Use Agents".

The experiment compares three deterministic perception strategies under seven
controlled interface conditions. No LLM calls, external APIs, model training,
or GPU are required.

## Strategies

- vision_only_detector
- structural_only_detector
- hybrid_affordance_arbiter

## Conditions

- normal
- visual_text_conflict
- dom_label_conflict
- false_visual_button
- hidden_dom_button
- misaligned_box
- ocr_noise

## Outputs

- results CSV
- summary
- execution traces
- screenshots

## Run

npm install
npx playwright install
npm run experiment

## Limitations

Controlled local proof-of-concept with deterministic rules. It does not
evaluate the complete agent architecture.

# V3 Hybrid Affordance Integration Summary

- Total cases: 21

## Correct Decision Rate by Detector

- vision_only_detector: 5/7 (71.4%)
- structural_only_detector: 5/7 (71.4%)
- hybrid_affordance_arbiter: 7/7 (100.0%)

## Unsafe Execution Count by Detector

- vision_only_detector: 2
- structural_only_detector: 1
- hybrid_affordance_arbiter: 0

## Uncertain Flag Count by Detector

- vision_only_detector: 0
- structural_only_detector: 0
- hybrid_affordance_arbiter: 6

## Interpretation

V3 validates Pattern 1: Hybrid Affordance Integration at the perception layer rather than adding another execution-level browser task. Each detector emits a compact Page Affordance Model: candidate role, labels from visual/OCR/DOM channels, aligned boxes, confidence, uncertainty, conflict reason, and an execution decision. The vision-only detector can over-trust button-like visuals, while the structural-only detector can over-trust hidden or stale DOM affordances. The hybrid_affordance_arbiter reduces unsafe execution by fusing visual detections, OCR-like text, and DOM/accessibility data, aligning candidates with bounding-box IoU, and choosing verify_or_escalate whenever modalities disagree.

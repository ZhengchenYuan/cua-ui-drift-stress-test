# V2 Mini Browser-Agent Stress Test Summary

- Total runs: 21
- Total successes: 16
- Overall success rate: 76.2%
- Total fallbacks: 6
- Total recoveries: 1
- Total verification checks: 96

## Success Rate by Agent

- structural_agent: 5/7 (71.4%)
- semantic_text_agent: 4/7 (57.1%)
- hybrid_resilient_agent: 7/7 (100.0%)

## Success Rate by Condition

- normal: 3/3 (100.0%)
- selector_drift: 2/3 (66.7%)
- label_drift: 2/3 (66.7%)
- layout_drift: 3/3 (100.0%)
- popup_obstruction: 1/3 (33.3%)
- ambiguous_buttons: 2/3 (66.7%)
- dynamic_delay: 3/3 (100.0%)

## Failures

- selector_drift / structural_agent: selector_not_found
- label_drift / semantic_text_agent: semantic_locator_not_found
- popup_obstruction / structural_agent: popup_blocked_click
- popup_obstruction / semantic_text_agent: popup_blocked_click
- ambiguous_buttons / semantic_text_agent: ambiguous_action

## Interpretation

V2 keeps the experiment deterministic but makes the task closer to a browser-agent loop: each policy must complete multiple fields, verify state, and record a trace. The structural agent is efficient when IDs are stable but brittle under selector drift and overlays. The semantic text agent tolerates selector drift but breaks when labels drift or action text becomes ambiguous. The hybrid resilient agent succeeds across the controlled stressors by combining structural attempts, semantic fallbacks, synonym handling, overlay recovery, retries, and verification.

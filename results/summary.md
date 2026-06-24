# UI Drift Stress Test Summary

- Total runs: 15
- Total successes: 11
- Overall success rate: 73.3%
- Fallback-triggered runs: 2

## Success Rate by Strategy

- structural_only: 3/5 (60.0%)
- text_based: 3/5 (60.0%)
- hybrid_fallback: 5/5 (100.0%)

## Success Rate by Condition

- normal: 3/3 (100.0%)
- position_drift: 3/3 (100.0%)
- selector_drift: 2/3 (66.7%)
- label_drift: 2/3 (66.7%)
- popup_obstruction: 1/3 (33.3%)

## Interpretation

The run shows how brittle single-representation strategies can be under targeted UI drift. Structural access handles layout and label changes when the DOM id remains stable, but fails when the selector changes or a modal blocks the click. Text access handles selector drift, but depends on the expected visible label and still lacks obstruction recovery. The hybrid fallback strategy combines these signals and recovers across all controlled conditions in this proof-of-concept.

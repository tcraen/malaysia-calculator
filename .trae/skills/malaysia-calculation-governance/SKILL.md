---
name: "malaysia-calculation-governance"
description: "Governs Malaysian calculation logic and rule updates. Invoke when adding or changing formulas, rates, assumptions, rounding, source references, or versioned rule files."
---

# Malaysia Calculation Governance

Use this skill when the task affects any statutory or financial calculation rule in the Malaysia calculator project.

## Core principles

1. Every rule needs a source, effective date, assumptions, and review record.
2. Calculations must be deterministic and reproducible.
3. Estimates must not be presented as official determinations.
4. Historical rule versions must remain reproducible.
5. Rounding rules must be explicit and tested.

## Workflow

1. Identify the affected calculator and the exact rule change.
2. Confirm the formula source and effective date.
3. Update the rule file or formula implementation in one place only.
4. Add or update tests for thresholds, boundaries, invalid inputs, and historical versions.
5. Ensure the result breakdown and warning states still match the assumptions.

## Use this skill for

- salary, EPF, SOCSO, EIS, PCB, loan, or invoice calculators
- rounding and money handling logic
- versioned rule packages
- stale-rule update messaging
- disclaimer and assumption review

## Avoid

- duplicating formulas across multiple screens
- silent in-place rule edits with no version tracking
- mixing display formatting with calculation logic
- storing money in imprecise forms without tests

# Malaysia Calculator

A governed, explainable Malaysia payroll calculation foundation. The first production slice is an EPF planning estimate: pure TypeScript calculation functions, versioned rule metadata, sen-safe money arithmetic, result breakdowns, accessible validation, print/export summaries, focused regression tests, and a static responsive PWA shell.

## Run locally

```bash
npm install
npm run check
npm run build
npx --yes serve dist
```

Open the local server URL in a browser. The app does not require a backend or runtime library.

## Calculation scope

The current calculator supports a monthly EPF planning estimate by gross wage, whole-year member age, and effective date. The implementation keeps formulas in `src/core/calculator.ts`, money arithmetic in `src/core/money.ts`, and governed rule metadata plus package validation in `src/core/rules.ts`.

Every rule package records its effective date, source, review record/status, assumptions, supported and excluded scope, and rounding method. The catalog is checked for unique IDs, valid/non-overlapping effective ranges, source metadata, review metadata, and declared scope before a calculation is accepted. Results are estimates and intentionally warn that the official KWSP Third Schedule wage table may differ from percentage arithmetic. The source reference is KWSP's contribution guidance: <https://www.kwsp.gov.my/member/overview/contribution>.

Money is represented as integer sen. Percentage calculations use integer numerator/denominator arithmetic with half-up rounding to the nearest sen. Display formatting is separate from calculation logic.

## Limitations and unresolved statutory blockers

- This is not an official KWSP determination or payroll filing tool.
- The baseline does not implement the full Third Schedule wage-band tables, SOCSO, EIS, PCB, expatriate/special member categories, voluntary top-ups, arrears, date-of-birth age semantics, or payroll-period nuances.
- The included 2024 and 2025 rule packages preserve the existing baseline assumptions; no new statutory rates were added in this slice.
- Rule packages remain provisional until an authorised reviewer validates the rates, effective dates, contribution table behaviour, and member-category assumptions against the current official KWSP materials. Production payroll use requires that external approval.
- The current source metadata is a governance reference, not evidence that the percentage baseline is a complete or current statutory implementation. Re-verify the official Third Schedule and any applicable circulars before release.

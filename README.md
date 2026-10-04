# Malaysia Calculator

A governed, explainable Malaysia payroll calculation foundation. The first production slice is an EPF planning estimate: pure TypeScript calculation functions, versioned rule metadata, sen-safe money arithmetic, result breakdowns, validation, focused regression tests, and a static responsive PWA shell.

## Run locally

```bash
npm install
npm run check
npm run build
npx --yes serve dist
```

Open the local server URL in a browser. The app does not require a backend or runtime library.

## Calculation scope

The current calculator supports a monthly EPF planning estimate by gross wage, age, and effective date. The implementation keeps formulas in `src/core/calculator.ts`, money arithmetic in `src/core/money.ts`, and governed rule metadata in `src/core/rules.ts`.

Every rule package records its effective date, source, review record, assumptions, and rounding method. Results are estimates and intentionally warn that the official KWSP Third Schedule wage table may differ from percentage arithmetic. The source reference is KWSP's contribution guidance: <https://www.kwsp.gov.my/member/overview/contribution>.

Money is represented as integer sen. Percentage calculations use integer numerator/denominator arithmetic with half-up rounding to the nearest sen. Display formatting is separate from calculation logic.

## Limitations

- This is not an official KWSP determination or payroll filing tool.
- The baseline does not yet implement the full Third Schedule wage-band tables, SOCSO, EIS, PCB, expatriate/special member categories, voluntary top-ups, arrears, or payroll-period nuances.
- The included 2024 and 2025 rule packages preserve the current baseline assumptions; they must be reviewed against the latest official source before production payroll use.

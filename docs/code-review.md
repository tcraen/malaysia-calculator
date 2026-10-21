# Code Review — Malaysia Calculator

## Resolution Status And Corrections

Historical findings follow; original line numbers refer to the pre-fix snapshot. Current evidence is in [the implementation plan](implementation-plan-malaysia-calculator.md#continuation-verification).

- H2 was inaccurate: the existing scenarios test suite was omitted from the initial study. `pnpm check` now verifies actual TypeScript checking, build and 34 passing tests, including scenario calculators.
- M2 was overstated: the tax functions are intentionally gated reusable core code, exercised with synthetic fixtures, not code to remove merely because the UI remains blocked.
- Shared date validation and ppm encoding were implemented; the service-worker cache is now v7 and includes `dates.js`. Statutory rates and approval gates are unchanged.
- Money-primitive consolidation, broader browser/offline validation, localization and governance work remain. No statutory approval is implied by passing tests.

Review against TypeScript/PWA best practices. Severity: Critical / High / Medium / Low.
No literal TODO/FIXME markers in source — pending work is encoded as `status: 'blocked'`/`'provisional'`. No verified test run exists (Node/pnpm were unavailable in the authoring environment), so "14 passing tests" is inspection-only.

## High

### H1. Two parallel, divergent money systems (largest maintainability hazard)
The codebase maintains two incompatible money representations:
- `money.ts` uses **`Sen` = branded `number`** (`types.ts` L1), BigInt only as intermediates.
- `scenarios.ts` uses **`Minor` = `bigint`** throughout (L1).

This forces duplicate primitives: `parseRinggit` (`money.ts` ≈L10) vs `parseMoney` (`scenarios.ts` ≈L51); `formatRinggit` (`money.ts` ≈L33) vs `formatMoney` (`scenarios.ts` ≈L67); `MONEY_PATTERN` duplicated (`money.ts` ≈L12, `scenarios.ts` ≈L41). `app.ts` imports both formatters and must pick the right one per calculator. Consolidate onto one representation (prefer the `bigint` `Minor`).

### H2. Entire scenarios engine has zero test coverage
`test/core.test.mjs` exercises only EPF/money/rules. All of `scenarios.ts` — loan amortization, flat rate, refinance break-even, affordability, savings, FD, unit/temperature conversion, progressive tax — has **no automated coverage**. This is the majority of the calculation code and the highest-risk untested surface for a finance tool.

## Medium

### M1. `isValidIsoDate` triplicated
Identical logic in `rules.ts` (≈L80-86), `calculator.ts` (≈L9-15), and `scenarios.ts` (≈L111-117). Extract one shared helper.

### M2. Dead / unreachable code
`calculateProgressiveTax` (`scenarios.ts` ≈L187-220) and its helper `validateTaxSchedule` (≈L123-163) are fully implemented but never imported by `app.ts` and have no UI form. The income-tax calculator is permanently blocked, so this is substantial dead code. Either wire it behind an approved schedule or remove it.

### M3. Brittle rate encoding in the EPF path
`calculator.ts` ≈L44 encodes the 5.5% 60+ rate as `multiplyRate(wage, rule.employee60PlusRate * 10, 1000)` — a hardcoded `×10 / 1000` trick that only works because 5.5×10 = 55 is an integer. Any finer-precision rate silently breaks this. Reuse the cleaner ppm approach from `scenarios.ts`.

### M4. `Sen`-as-`number` is inherently fragile
`addMoney` (`money.ts` ≈L29-31) reduces with BigInt then calls `sen(Number(...))`, which throws if the result exceeds `Number.MAX_SAFE_INTEGER` (≈L4-5). It only survives because `parseRinggit` caps values (≈L17). The `bigint` `Minor` design in `scenarios.ts` is the robust pattern; migrate the EPF path to it (ties into H1).

## Low

### L1. Rounding method consistency
`divideHalfUp` (`scenarios.ts` ≈L76-80) rounds halves away from zero (recursive for negatives) — consistent and defensible, but differs from banker's rounding. Verify it matches official "half-up-to-sen" when a real statutory schedule is approved.

### L2. Large BigInt exponentiation in loan math (latent cost)
`paymentFor`/`principalForPayment` compute `base ** periods` / `denominator ** periods` as BigInts (`scenarios.ts` ≈L170-171,L182-183). With `periods` up to 600 these are ~4,000-digit BigInts; refinance does it twice plus a full amortization loop. Correct and exact, but a latent cost at the 600-month ceiling.

### L3. Service-worker staleness risk
`APP_SHELL` (`sw.js` ≈L3) is a hardcoded list that must be manually kept in sync with emitted modules; a new core module not added here is uncached offline. Cache version is a manual `v6` string (≈L2) requiring a manual bump. Add a build check that fails if an emitted module is missing from the precache list.

### L4. Hardcoded provisional rates
EPF rates and the RM5,000 threshold are hardcoded literals (`rules.ts` ≈L49-54,L71-76); the RM5.00 fixed 60+ employer contribution (≈L54,L76) is an acknowledged baseline assumption. Both packages are `status: 'provisional'`. This is by-design governance, not a bug, but it must not flip to "working" without the official KWSP Third Schedule.

### L5. Documentation / behavior drift
README understates scope ("EPF planning estimate") while `index.html` ships seven calculator categories. SW registration (`index.html` ≈L95) fires on parse, not "after page load" as the README claims. `validate()` in `calculator.ts` ≈L21 casts `wage as number` though `Sen` is already a number brand — harmless but reflects the awkward branded-number design.

## Security — generally good (no action required beyond notes)
- **XSS:** All user-derived values render via `textContent` (`app.ts` ≈L191-192,L283,L357) — safe. The only `innerHTML` use is a static, input-free table header (`app.ts` ≈L277), not an injection vector. Export builds a `text/plain` Blob, not HTML. No user input flows into `innerHTML`/`insertAdjacentHTML`/`eval`.
- Zero production dependencies → minimal supply-chain surface.

## Positives (do not regress)
- Governance-first design: statutory calculators fail closed unless a dated, source-backed, reviewer-approved package is bundled.
- Strong rule-package validation (duplicate IDs, overlapping/reversed date ranges, URL/source/review completeness, staleness warnings).
- Integer-sen / BigInt money math avoids floating-point drift.
- Strict TypeScript config (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`).
- Correct PWA offline model (network-first navigation + cache-first assets).

## Priority Order
1. H2 (test the scenarios engine) — biggest correctness risk for a finance tool.
2. H1 + M4 (unify money systems) — removes the core structural debt.
3. M1–M3 (de-dup, dead code, brittle rate).
4. Low items opportunistically; keep statutory calculators fail-closed until approved packages land.

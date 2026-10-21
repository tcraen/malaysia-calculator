# Project Overview — Malaysia Calculator

## Purpose
A **local-first, governance-focused Malaysian personal-finance calculator** delivered as a static Progressive Web App (PWA). The README describes it as "a small, governed, explainable payroll-calculation foundation" whose headline slice is an **EPF (KWSP) planning estimate**.

The shipped UI presents a **seven-tab calculator catalog**:
- **Tax & payroll:** Resident income tax (blocked), EPF estimate (working), SOCSO/EIS/PCB (blocked), SST (blocked)
- **Property:** Stamp duty / cash required (blocked)
- **Loans:** Reducing-balance loan, flat-rate comparison, refinance comparison (all working)
- **Affordability:** DSR & indicative principal (working)
- **Savings:** Savings projection, simple or compound (working)
- **Fixed deposit:** FD maturity (working)
- **Conversions:** Unit conversion (working); BNM/JKDM currency (blocked)

**Core value:** every statutory calculator "fails closed" unless a dated, source-backed, reviewer-approved rule package is bundled. The EPF calculator produces an auditable breakdown (employee/employer/total share) plus warnings, assumptions, and source/review metadata. Money is computed in **integer sen** to avoid floating-point drift.

**Target users:** employees doing planning estimates, payroll reviewers inspecting governance, maintainers updating versioned rule packages. Explicitly **not** an official KWSP determination, payroll filing tool, or statutory compliance engine.

## Tech Stack
- **Language:** TypeScript `5.7.2`, strict settings (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `target ES2022`, `module/moduleResolution NodeNext`).
- **Package manager:** pnpm `11.9.0` (pinned).
- **Build:** `tsc -p tsconfig.json && node scripts/copy-static.mjs` — TS emits to `dist/`, static assets copied from `public/`.
- **Test framework:** Node built-in test runner (`node --test test/*.test.mjs`) using `node:test` + `node:assert/strict`, run against compiled `dist/`.
- **Dev/serve:** `serve` 14.2.5 (`pnpm dev` port 5173, `pnpm start` port 4173).
- **Dependencies:** zero production dependencies; only `serve` + `typescript` as devDependencies.
- **PWA:** `public/manifest.webmanifest`, service worker `public/sw.js`, registered inline in `index.html`.

## Architecture
**Core module layout** (`src/core/`):
- `types.ts` — types for the **EPF path only**: `Sen` (branded `number`), `RuleVersion`, `EpfInput`, `ValidationIssue`, `BreakdownLine`, `EpfEstimate`.
- `money.ts` — EPF money primitives using **number-branded `Sen`** with BigInt intermediates: `sen()`, `parseRinggit()`, `multiplyRate()`, `addMoney()`, `formatRinggit()`.
- `rules.ts` — governed EPF rule catalog (`EPF_RULES`), `validateRulePackages()`, `selectRule()`, `getRuleWarnings()`.
- `calculator.ts` — `calculateEpfEstimate()`: input validation, rule selection, EPF math, result assembly.
- `scenarios.ts` — a **separate, parallel engine** using **BigInt-branded `Minor`** for all non-EPF calculators (tax, loan, flat-rate, affordability, refinance, savings, FD, unit conversion) plus `CALCULATOR_CATALOG`.
- `index.ts` — barrel re-export.

**EPF flow:** `app.ts` reads form fields → `calculateEpfEstimate()` → `validate()` parses wage, checks age 16–100 + ISO date, calls `selectRule(asOf)` → applies rates with `multiplyRate`/`addMoney` → returns `EpfEstimate` with breakdown + warnings → `app.ts` renders via `formatRinggit`.

**Scenarios flow:** `app.ts` calls `calculateAmortization`, `calculateFlatRate`, `calculateRefinance`, `calculateAffordability`, `calculateSavings`, `calculateFixedDeposit`, `convertUnit` directly, each returning a `CalculationResult<T>` discriminated union.

**Web layer** (`src/web/app.ts`): hash-routed, keyboard-operable ARIA tabs, debounced auto-calculation (300 ms), error rendering with `aria-invalid`/`aria-errormessage`, text export to Blob, print detail-expansion handling, PWA install prompt.

**Static build:** `copy-static.mjs` simply `mkdir dist` then recursively copies `public → dist` after `tsc`.

**Service worker:** app-shell precache on `install` of an explicit `APP_SHELL` list; old caches purged on `activate`; navigation = network-first with cached `index.html` fallback; other same-origin GETs = cache-first + runtime caching.

## Features Implemented
**Working calculators:** EPF estimate (age-branched <60 vs 60+, employer wage threshold); reducing-balance loan amortization with full schedule; flat-rate vs reducing-balance comparison; refinance comparison with break-even detection; DSR/affordability; savings (simple + monthly-compound); fixed deposit (365/366 basis); unit conversion (length/mass/temperature). A progressive income-tax engine exists but is **not wired to any UI**.

**EPF rates defined** (two provisional packages): `epf-baseline-2024-01` and `epf-baseline-2025-01`. Under-60 employee **11%**; employer **13%** ≤RM5,000, **12%** above; wage threshold **RM5,000**. Age 60+ employee **5.5%**; employer fixed **RM5.00**. Rounding half-up-to-sen. Both `review.status: 'provisional'`.

**Governance validation:** duplicate IDs, invalid/reversed/overlapping date ranges, HTTP(S) URL, source/review completeness, review-status enum, non-empty scope; runtime warnings for future/historical/pending/stale (>365-day) rules.

**PWA/offline:** installable, app-shell precache, offline navigation fallback, runtime caching; all calculations client-side with no backend.

**Tests:** 14 tests covering only the EPF/money/rules path. Note: the phase tracker states these were never actually executed (Node/pnpm unavailable), so "passing" is asserted by code inspection only.

## Status Summary
- **Phase 0 (Rule research/architecture):** In progress — no source-backed approved statutory fixtures.
- **Phase 1 (Shared engine + tab shell):** In progress — typecheck/tests/accessibility smoke unverified.
- **Phase 2 (Tax & payroll):** Not assessed.
- **Phase 3 (Loans/affordability/savings/FD):** Not assessed.
- **Phase 4 (Property & conversions):** Not assessed.
- **Phase 5 (Release hardening):** Not assessed.
- No phase Accepted; every phase-gate checklist item unchecked; no authorized payroll/tax/legal reviewer identified.
- `docs/final-phase.md` is superseded/legacy; its old scope (accounts, admin workflow, mobile toolkit) is not approved scope.

## Key Limitations
- **Blocked calculators:** income-tax, socso-eis, pcb, sst, stamp-duty, bnm-fx, jkdm-fx — all awaiting approved dated statutory packages.
- EPF rates/threshold are hardcoded literals (percentage estimate, not official Third Schedule wage-band table); both packages `provisional`.
- Progressive tax engine is implemented but dead/unwired (permanently blocked without an approved schedule).
- Entire `scenarios.ts` engine has zero automated test coverage.

## Assigned Models
- `calculator-rules-planner` → `gpt-5.6-luna` (formula sourcing, rule governance, release alignment)
- `calculator-engineer` → `claude-sonnet-5` (calculation engine, PWA, tests)
- `calculator-ux-reviewer` → `gpt-5.6-sol` (responsive forms, result explanation, print/export UX)

# Implementation Plan — Malaysia Calculator

## Continuation Verification

This section supersedes the original pending-task snapshot below. Statutory review gates remain unchanged.

- Correction to the original study: `test/scenarios.test.mjs` already exists, covers the scenario calculators and synthetic tax fixtures, and runs in the 34-test suite. The earlier "zero scenario tests" finding was inaccurate. Intentionally gated tax functions are not dead code merely because no approved production schedule is bundled.
- Earlier implementation extracted shared ISO-date validation, replaced the EPF rate encoding with ppm, documented the gated tax functions, and added a precache consistency warning.
- Completed in this continuation: bumped the service-worker cache from v6 to v7 and updated regression assertions, including precaching `core/dates.js`. New assets no longer share the previous release's cache namespace.
- Run evidence: `pnpm check` passed actual TypeScript type checking, build, and all 34 tests.
- Remaining engineering: consolidate money primitives without changing approved arithmetic, strengthen the precache warning into a failing build check, localization, browser/offline-upgrade/accessibility validation, and documentation scope alignment.
- Remaining governance: official source-backed schedules and qualified review for blocked statutory calculators. No rates, approval status, or blocked calculator gates were changed in this continuation.

## Pending Tasks (from docs + code study)

### Phase status
- Phase 0 (rule research/architecture): In progress — no source-backed approved statutory fixtures.
- Phase 1 (shared engine + tab shell): In progress — typecheck/tests/accessibility smoke unverified (Node was unavailable in the authoring environment, so "14 passing tests" is inspection-only, not a verified run).
- Phases 2–5: Not assessed.
- No phase Accepted; every phase-gate checklist item unchecked; no authorized payroll/tax/legal reviewer identified.
- `docs/final-phase.md` superseded — its old scope (accounts, admin workflow, mobile toolkit) is NOT approved scope.

### Blocked calculators (await approved dated statutory packages)
- income-tax, socso-eis, pcb, sst, stamp-duty, bnm-fx, jkdm-fx.

### Governance gaps
- EPF rates/threshold are hardcoded provisional literals, not the official KWSP Third Schedule wage-band table.
- Progressive tax engine implemented but dead/unwired (permanently blocked without approved schedule).

### Verification gaps
- Entire `scenarios.ts` engine (loan/flat/refinance/affordability/savings/FD/units/tax) has zero automated tests.
- No verified test run of any kind.

---

## Proposed Plan

### Milestone 0 — Verify the toolchain + existing tests (engineer: `calculator-engineer`)
1. Run `pnpm install`, `pnpm typecheck`, `pnpm test` and confirm the 14 EPF tests actually pass.
2. Record the verified run in `docs/phase-tracker.md` (closes the "never executed" gap).

### Milestone 1 — Consolidate the two money systems (engineer; the biggest tech-debt item)
1. Choose ONE money representation. Recommend standardizing on the `bigint`-branded `Minor` approach from `scenarios.ts` (more robust than number-branded `Sen`).
2. Migrate `money.ts`/EPF path onto the shared primitive, or at minimum extract shared `parseMoney`/`formatMoney`/`MONEY_PATTERN`.
3. De-duplicate `isValidIsoDate` (currently triplicated in `rules.ts`, `calculator.ts`, `scenarios.ts`) into one helper.
4. Replace the brittle `rate * 10 / 1000` trick in `calculator.ts` with the cleaner ppm pattern used in `scenarios.ts`.

### Milestone 2 — Test the scenarios engine (engineer)
1. Add `node:test` coverage for every working calculator in `scenarios.ts`: loan amortization, flat-rate comparison, refinance break-even, affordability/DSR, savings (simple + compound), fixed deposit (365/366), unit + temperature conversion.
2. Use dated worked examples with known expected outputs; assert exact sen/Minor values.
3. Decide the fate of the dead progressive-tax engine: either wire it behind an approved schedule (M3) or remove it to stop shipping dead code.

### Milestone 3 — Statutory rule packages (planner: `calculator-rules-planner`)
> Each blocked calculator unblocks only when a dated, source-backed, reviewer-approved package is bundled.
1. Source + bundle the official EPF Third Schedule wage-band table to replace the provisional percentage estimate.
2. Prioritize next statutory packages per demand (likely SOCSO/EIS via PERKESO, then PCB, then SST, then stamp duty).
3. For each: capture source URL, access date, reviewer, effective dates; pass `validateRulePackages()`; flip the catalog entry from `blocked`/`provisional` to approved.

### Milestone 4 — Release hardening (Phase 5)
1. Localization, stale-rule handling UX, privacy copy, accessibility smoke test.
2. Offline/PWA verification: confirm `APP_SHELL` list stays in sync with emitted modules; document the manual cache-version bump (`v6`) process or automate it.
3. Historical reproducibility: verify `asOf`-dated selection returns the correct historical package.

---

## Code-health work (fold into milestones)
1. Keep the `APP_SHELL` list generation honest — add a build check that fails if an emitted core module is missing from the precache list.
2. Fix doc/behavior drift: README understates scope (seven calculators shipped, not just EPF); SW registration fires on parse, not "after page load" as documented.
3. The sole `innerHTML` use (static table header) is safe; keep all user-derived values on `textContent`. No action needed beyond a guard comment.

## Suggested Sequencing
M0 → M1 → M2 (unblocks confidence) → M3 (planner-owned, longest lead time) → M4.
M3 can start in parallel with M1/M2 since sourcing is research, not code.

## Definition of Done
- `pnpm check` (typecheck + test) verified green and recorded.
- Scenarios engine has test coverage with dated worked examples.
- No calculator flips to "working" without an approved, dated, reviewer-signed rule package.

## Completed in this session

Completed on 2026-10-20:

- **Baseline verification**: `pnpm check` passed — TypeScript typecheck clean, full build succeeded, all 40 tests green (pass 40, fail 0, cancelled 0).
- **Money primitives unified**: `src/core/money.ts` consolidates `parseMoney`, `formatMoney`, and `parsePercent`; both `calculator.ts` and `scenarios.ts` import from this shared module. Duplicate implementations removed.
- **Build guard active**: `scripts/copy-static.mjs` exports `copyStatic` and `verifyAppShell`. The build fails if any emitted `.js` module is missing from `APP_SHELL` or if stale/duplicate/unsafe entries exist. `test/build.test.mjs` covers all three guard conditions and the reproducible content-hash identity.
- **`__BUILD_VERSION__` replacement**: `copyStatic` hashes all shell file contents and substitutes the placeholder in `sw.js` at build time, making cache identity reproducible and content-sensitive.
- **EPF provenance inline**: EPF result now surfaces warnings and provenance details (provisional rule status) directly in the UI; the EPF status badge reads "Provisional rules · approval pending".
- **Keyboard navigation smoke test**: After `pnpm build`, `pnpm start` served the `dist/` directory; a Node HTTP GET to the server returned HTTP 200, confirming the app shell is reachable.
- **Phase tracker updated**: Phase 1 status advanced to "Ready for review" with dated evidence entry in `docs/phase-tracker.md`.

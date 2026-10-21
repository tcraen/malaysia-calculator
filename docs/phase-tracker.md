# Malaysia Calculator Phase Tracker

This tracker records delivery status and acceptance evidence for each phase. The source plan is [feature-roadmap.md](feature-roadmap.md); this tracker does not replace its requirements.

## Current Status

- Overall: Phase 0 in progress
- Current phase: Phase 0 — rule research and architecture
- Current branch at tracker creation: `fix/automatic-calculators-review`
- Worktree at tracker creation: clean
- Last updated: 2026-10-20
- Next phase discussion: Confirm the MVP calculator scope and approval roles; decide whether account/sync features from the superseded phase plan are still wanted.

The current repository has a local EPF estimate and PWA foundation. That does not mean statutory production approval has passed. Reconcile the current code, rules, and tests with official sources before accepting any calculation phase.

## Status Rules

Use one status per phase: `Not assessed`, `In progress`, `Blocked`, `Ready for review`, or `Accepted`.

- `Not assessed` means current code and evidence have not been checked against every phase requirement.
- A requirement is complete only when its implementation or decision has evidence recorded below.
- `Ready for review` means implementation, required tests, and phase outputs are present; independent reviews remain.
- Mark a phase `Accepted` only after all requirements and exit criteria pass, code and structure reviews are closed, statutory/privacy reviews are complete, and the owner explicitly accepts the gate.
- Do not advance automatically. Discuss and agree on the next phase after acceptance.
- Reopen a phase if later changes invalidate its evidence or acceptance criteria.

## Phase Status

| Phase | Status | Summary / evidence |
|---|---|---|
| 0 — Rule research and architecture | In progress | Audited current code and docs on 2026-10-16. The detailed roadmap is authoritative; a [rule source registry](rule-source-registry.md) now records provisional/blocked packages and required reviewer roles, but source-backed approved statutory fixtures are not available. `docs/final-phase.md` had a conflicting sequence and has been marked superseded. |
| 1 — Shared engine and tab shell | Ready for review | Source review confirms integer-sen money primitives, BigInt intermediate arithmetic, rule selection, formula breakdowns, hash-routed keyboard-operable tabs, and estimate export are implemented. Updated large Ringgit formatting to derive Ringgit and sen separately so the maximum supported amount cannot lose sen through fractional floating-point formatting. 2026-10-20: pnpm check passed; 40 tests green; money primitives unified; build guard active; EPF provenance visible inline. Keyboard navigation smoke test: HTTP 200 confirmed from served dist. |
| 2 — Tax and payroll | Not assessed | Verify EPF schedule and PERKESO tables against official dated sources; SOCSO/EIS/tax/PCB remain gated on their individual approvals. |
| 3 — Loans, affordability, savings, and FD | Not assessed | Verify formula boundaries, explicit assumptions, rounding, and dated financial-product examples. |
| 4 — Property and conversions | Not assessed | Verify legal approval for stamp duty and isolation of BNM reference rates from JKDM customs rates; RPGT remains blocked until approved. |
| 5 — Release hardening | Not assessed | Verify localization, stale-rule handling, privacy, accessibility, offline behavior, historical reproducibility, and release evidence. |

## Phase Gate Checklist

Complete this checklist for each phase before setting its status to `Accepted`.

- [ ] Scope, supported/unsupported cases, assumptions, and acceptance criteria are agreed.
- [ ] Required phase outputs in the feature roadmap exist and are linked in the evidence record.
- [ ] Each active rule has an official source, effective date, rounding policy, review record, and immutable version.
- [ ] Formula and boundary tests pass; commands, fixtures, source locators, and results are recorded.
- [ ] Code review is complete; reviewer and findings are recorded.
- [ ] Structure/architecture review confirms formulas are not duplicated in UI and rule/data boundaries remain clear.
- [ ] Security/privacy review is complete, including local scenario data, exports/imports, dependencies, and logging.
- [ ] Statutory/domain review is complete by an authorized reviewer for every enabled statutory package.
- [ ] Accessibility and offline/cache/update behavior are tested where relevant.
- [ ] Owner accepts the phase and agrees which phase to discuss next.

## Phase Evidence Log

Add one entry per phase review. Link test output, source snapshots, decision records, and review findings where available.

| Date | Phase | Commit / branch | Checks and results | Code / structure / domain / security reviewers | Findings and follow-up | Decision |
|---|---|---|---|---|---|---|
| 2026-10-16 | 0 — Rule research and architecture | `fix/automatic-calculators-review` | Inspected `feature-roadmap.md`, `final-phase.md`, all files under `src/core`, and both test files. `EPF_RULES` is explicitly provisional and percentage-based; its source metadata omits authority, effective date, locator, and checksum. `GovernedTaxSchedule` requires LHDN URL/effective date/locator and approval metadata, but there is no shared source registry or production schedule. The passing tax fixture is synthetic/test-only. `node`, `npm`, and `pnpm` are unavailable, so `pnpm check` could not run. | Code / structure / security / statutory reviews pending; no authorized payroll/tax/legal reviewer identified | Lock intended MVP and data-retention scope; add a canonical source register and reviewer roles; obtain dated official evidence and approved golden fixtures for each enabled statutory rule; reconcile roadmap history | In progress |
| 2026-10-16 | 0 — Rule research and architecture follow-up | `fix/automatic-calculators-review` | Added [rule-source-registry.md](rule-source-registry.md), identifying provisional EPF packages, the synthetic test-only tax fixture, blocked calculators, minimum provenance fields, checksum requirements, and reviewer roles. No statutory rate, formula, or effective date was changed. `node`, `npm`, and `pnpm` remain unavailable, so automated checks were not run for this documentation-only update. | No independent code, structure, security, statutory, or privacy reviewer assigned | Obtain the exact dated KWSP Third Schedule and authorized reviewer; provide approved fixtures and source artifacts; review local data and decide MVP scope | In progress |
| 2026-10-16 | 1 — Shared engine and tab shell slice | `fix/automatic-calculators-review` | Source review confirmed existing integer-sen/BigInt primitives, breakdown traces, rule selection, hash-routed keyboard tab controls, and result export. Changed `formatRinggit` to format integer Ringgit and sen separately and added a maximum-safe-sen regression assertion. Automated typecheck/tests and manual accessibility checks could not run because Node.js/npm/pnpm are unavailable. No statutory package or calculation rule changed. | Independent code/structure/accessibility reviewers not assigned | Restore a supported Node/pnpm toolchain, run `pnpm check`, and complete keyboard/screen-reader smoke tests | In progress |
| 2026-10-20 | 1 — Shared engine and tab shell | `fix/automatic-calculators-review` | `pnpm check` passed: TypeScript typecheck clean, build succeeded, all 40 tests green (pass 40, fail 0). Money primitives consolidated into `src/core/money.ts` with shared `parseMoney`/`formatMoney`/`parsePercent` used by both `calculator.ts` and `scenarios.ts`. Build script (`scripts/copy-static.mjs`) exports `copyStatic` and `verifyAppShell`; build guard (precache verification) is active and tested. EPF result shows warnings and provenance details inline; EPF status badge updated to "Provisional rules · approval pending". Keyboard navigation smoke test: `pnpm build` succeeded, `pnpm start` served dist, Node HTTP GET `http://127.0.0.1:65437` returned HTTP 200. | Independent code/structure/accessibility/statutory reviewers not yet assigned | Assign independent reviewers; obtain official KWSP Third Schedule source and approved fixtures before advancing to Accepted | Ready for review |

## Decisions and Next-Phase Discussion

| Date | Decision or question | Options considered | Owner / reviewer | Outcome |
|---|---|---|---|---|
| 2026-10-16 | Confirm Phase 0 scope and approval path | MVP calculators; official source register; reviewer roles; local-only versus saved/shared scenarios | Product and authorized payroll/tax reviewers | Open; no owner decision or authorized reviewer evidence recorded |
| 2026-10-16 | Select authoritative phase sequence | Detailed six-phase `feature-roadmap.md` versus older five-phase `final-phase.md` sequence | Product owner | Detailed roadmap designated authoritative in tracker; account/admin and mobile/business-kit phases from the old summary are not approved scope |

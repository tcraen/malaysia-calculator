# Malaysia Calculator

Malaysia Calculator is a small, governed, explainable payroll-calculation foundation. Its current user-facing slice is a static progressive web app (PWA) for an EPF planning estimate. The project keeps statutory assumptions visible, versions rule packages by effective date, calculates money in integer sen, and returns an auditable breakdown with warnings and source/review metadata.

This repository is intentionally narrower than a complete payroll product. It provides a transparent estimate that can support planning, review, and further implementation work; it does not replace an official KWSP determination, payroll filing workflow, or professional statutory review.

## Purpose

The project is designed to make a calculation path inspectable:

1. A user enters gross monthly wage, whole-year member age, and an effective date.
2. The calculator validates the inputs and the bundled rule catalog.
3. The matching effective-date rule package is selected deterministically.
4. Employee and employer contributions are calculated using sen-safe arithmetic.
5. The result includes a breakdown, warnings, assumptions, supported/excluded scope, and source/review information.

The code is dependency-light: TypeScript is compiled to browser-ready JavaScript, static assets are copied into `dist`, and no backend or runtime service is required.

## Feature roadmap

The governed expansion plan for tabbed tax/payroll, property, loans, affordability, savings, fixed-deposit, and conversion calculators is documented in [docs/feature-roadmap.md](docs/feature-roadmap.md). The roadmap defines formula boundaries, source and approval governance, data models, UX requirements, tests, delivery phases, acceptance gates, and unresolved statutory reviews.

## Supported EPF estimate scope

The current implementation supports:

- A monthly EPF planning estimate from gross monthly wage, whole-year age, and a governed effective date.
- Baseline member branches for ages 16–59 and ages 60–100.
- The bundled 2024 historical and 2025 current baseline rule packages.
- Employee and employer contribution lines, a total contribution, formulas, warnings, and a plain-text export summary.
- Rule selection by effective date, including reproducible historical selection.
- Integer-sen parsing, percentage arithmetic, and half-up rounding to the nearest sen.

The current baseline uses the rates and assumptions declared in `src/core/rules.ts`. It is deliberately a percentage-based planning estimate and warns that the official KWSP Third Schedule wage table may produce different ringgit amounts at individual wage bands.

## Statutory limitations

This is not an official KWSP determination, payroll filing tool, statutory compliance engine, or legal/accounting advice. The following limitations are intentional and must be resolved or explicitly accepted before production payroll use:

- The full KWSP Third Schedule wage-band table is not implemented; the baseline uses percentage arithmetic and a declared employer threshold.
- SOCSO, EIS, PCB, voluntary top-ups, arrears, special or expatriate member categories, and payroll-period nuances are outside the supported scope.
- Age is entered as a whole-year member age. Date-of-birth and contribution-period age semantics are not calculated.
- The included rule packages are provisional. An authorised reviewer must validate rates, effective dates, contribution-table behaviour, member-category assumptions, and applicable circulars against current official materials.
- Source and review metadata provide governance evidence for the bundled package, not proof that the implementation is complete or current.
- Re-verify the official KWSP Third Schedule and applicable guidance before relying on an estimate for payroll processing.

The current source reference is KWSP contribution guidance: <https://www.kwsp.gov.my/member/overview/contribution>.

## Architecture and layout

The application is a static TypeScript PWA with a small calculation core:

```text
src/
  core/
    calculator.ts  input validation, rule selection, EPF calculation, result assembly
    money.ts       ringgit parsing, sen arithmetic, percentage rounding, formatting
    rules.ts       rule packages, source/review metadata, catalog validation, warnings
    types.ts       Sen, inputs, rules, breakdowns, results, validation types
    index.ts       public exports for the calculation core
  web/
    app.ts         form handling, rendering, warnings, print/export, install prompt
public/
  index.html       accessible application shell
  styles.css       responsive visual styles and print styles
  manifest.webmanifest  PWA metadata
  sw.js            app-shell cache and offline navigation fallback
scripts/
  copy-static.mjs  copies public/ into dist/ after TypeScript compilation
test/
  core.test.mjs    regression tests for calculations and governance validation
dist/              generated build output; ignored by Git
```

The calculation core does not depend on the DOM. `src/web/app.ts` consumes the core result and renders the browser interface. `src/core/rules.ts` is the governed rule boundary: it contains effective dates, rates, assumptions, supported/excluded scope, source metadata, review records, and validation for duplicate IDs, invalid ranges, incomplete metadata, and overlapping packages.

## Prerequisites

- Node.js with a version that supports the repository's TypeScript and ESM setup.
- pnpm `11.9.0`, declared by the `packageManager` field in `package.json`.
- A browser for the built static app. A local static HTTP server is required for service-worker/PWA behaviour; opening `dist/index.html` directly may not register the service worker.

Confirm the package-manager version with:

```bash
pnpm --version
```

The expected output is `11.9.0`.

## Install, develop, check, build, and start

Run all commands from the repository root. Install the exact dependency versions recorded in `pnpm-lock.yaml`:

```bash
pnpm install --frozen-lockfile
```

### Development

Build the app and serve it locally on port `5173`:

```bash
pnpm dev
```

Open <http://127.0.0.1:5173>. The development command builds once before starting the pinned local static server. Restart it after source changes to rebuild `dist`.

### Checks and production-style serving

Run the complete validation command:

```bash
pnpm check
```

For a production-style local run, build first and then serve the existing `dist` directory on port `4173`:

```bash
pnpm build
pnpm start
```

Open <http://127.0.0.1:4173>. `pnpm start` only serves the existing build; it does not create or refresh `dist`, so always run `pnpm build` first.

`pnpm check` performs the TypeScript no-emit type check and the regression test command. The test command builds first, then runs `node --test test/core.test.mjs`. `pnpm build` emits compiled JavaScript under `dist` and copies the static files from `public`. Both server workflows use the exact `serve` version installed as a project devDependency.

The scripts in `package.json` are:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Build once, then serve `dist` at `http://127.0.0.1:5173`. |
| `pnpm start` | Serve the existing `dist` at `http://127.0.0.1:4173`; run `pnpm build` first. |
| `pnpm build` | Compile TypeScript and copy static assets into `dist`. |
| `pnpm typecheck` | Run the TypeScript compiler without emitting files. |
| `pnpm test` | Build and run the Node regression tests. |
| `pnpm check` | Run type checking and the full test command. |

## PWA and offline behaviour

The built app is installable where the browser supports the PWA install prompt. The web shell registers `public/sw.js` after page load, and the service worker caches the application shell: the HTML, CSS, manifest, service worker, web module, and compiled core modules.

After the shell has been loaded successfully over HTTP, repeat visits can use cached application assets when offline. Navigation falls back to the cached `index.html` if a network request fails, while same-origin GET responses are cached as they are fetched. The calculator performs its calculation locally and does not require a backend or network request after its assets are available.

Offline availability does not make the statutory assumptions current. The displayed rule package, source access date, review status, and warnings remain the authoritative governance signals for the bundled estimate.

## Rule governance and source review

Each `RuleVersion` records:

- A unique ID, calculator name, effective start/end dates, and current or historical status.
- Source title, URL, and access date.
- Assumptions plus explicitly supported and excluded scope.
- Review date, reviewer, review note, and provisional/approved/retired status.
- Rounding method and the contribution-rate parameters used by the calculation.

`validateRulePackages` checks IDs, ISO dates, non-reversed and non-overlapping effective ranges, HTTP(S) source URLs, source/review completeness, review status, and non-empty scope declarations. A calculation is rejected if the bundled catalog has governance issues. A successful estimate still emits warnings for provisional review, historical rules, future effective dates, stale metadata, and the statutory-table limitation.

When reviewing or changing a rule package, compare it with current official KWSP material, record the source access date and review decision, preserve historical packages for reproducibility, and run the complete check command. Updating a rate without updating its assumptions, source, review record, tests, and documented limitations is not sufficient governance.

## Configuration

There is no environment-variable configuration or remote API. The effective configuration is version-controlled in `src/core/rules.ts`:

- `EPF_RULES` is the ordered rule catalog.
- `source`, `review`, `assumptions`, `scope`, and `rounding` describe governance metadata.
- Rate and threshold fields define the current baseline calculation parameters.

The browser form supplies `grossMonthlyWage`, `age`, and `asOf`. Do not add untracked statutory behaviour in the UI; extend the typed rule package, validation, calculation, tests, and limitations together.

## Domain model

The following diagram reflects the current rule package, source/review metadata, calculation operation, result, breakdown, and warning structures. It does not imply persistence or a server-side database.

```mermaid
erDiagram
    RULE_PACKAGE ||--|| SOURCE_METADATA : has
    RULE_PACKAGE ||--|| REVIEW_RECORD : has
    RULE_PACKAGE ||--|| SCOPE_METADATA : declares
    CALCULATION }o--|| RULE_PACKAGE : selects
    CALCULATION ||--|| RESULT : produces
    RESULT ||--|{ BREAKDOWN_LINE : contains
    RESULT ||--o{ VALIDATION_ISSUE : warns

    RULE_PACKAGE {
        string id
        string calculator
        date effectiveFrom
        date effectiveTo
        string status
        number contributionRates
        number wageThresholdRinggit
    }
    SOURCE_METADATA {
        string title
        string url
        date accessedOn
    }
    REVIEW_RECORD {
        date reviewedOn
        string reviewer
        string note
        string status
    }
    SCOPE_METADATA {
        string supported
        string excluded
    }
    CALCULATION {
        string grossMonthlyWage
        string age
        date asOf
    }
    RESULT {
        boolean ok
        number employeeContribution
        number employerContribution
        number totalContribution
        string selectedRuleId
    }
    BREAKDOWN_LINE {
        string id
        string label
        string formula
        number amountSen
        string kind
    }
    VALIDATION_ISSUE {
        string field
        string code
        string message
        string severity
    }
```

## Use cases

The supported use cases are intentionally limited to estimation, inspection, and maintenance of the governed baseline. They do not include payroll filing, statutory submission, or unsupported contribution schemes.

```mermaid
flowchart LR
    Employee([Employee])
    Reviewer([Payroll reviewer])
    Maintainer([Maintainer])

    subgraph Calculator[Malaysia Calculator]
        Enter[Enter wage, age, and effective date]
        Estimate[Calculate EPF planning estimate]
        Inspect[Inspect breakdown, warnings, assumptions, and source]
        Export[Print or export estimate summary]
        Review[Review rule package source and review metadata]
        Maintain[Update versioned rule packages and tests]
        Check[Run type check, build, and regression tests]
    end

    Employee --> Enter
    Enter --> Estimate
    Estimate --> Inspect
    Employee --> Export
    Inspect --> Export
    Reviewer --> Inspect
    Reviewer --> Review
    Maintainer --> Review
    Maintainer --> Maintain
    Maintain --> Check
    Review --> Check
```

## License and release posture

No production statutory approval is implied by the current version. Before release for payroll use, obtain the required external review and replace or explicitly govern each unresolved limitation above.

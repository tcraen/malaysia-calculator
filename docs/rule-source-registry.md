# Malaysian Rule Source Registry

This registry records provenance and approval state for calculation rules in
the repository. A URL by itself is not proof that a rule package matches the
source. Missing fields remain explicit; do not infer or fill them from memory.

## Status meanings

- `Provisional`: an estimate or draft exists, but it is not approved for
  statutory or payroll use.
- `Blocked`: no production calculation is available until dated official
  evidence and required review are recorded.
- `User scenario`: all relevant financial assumptions are entered by the user;
  the result is not an official determination.

## Bundled rule records

| Calculator / package | Authority and source | Effective period and locator | Repository state | Required follow-up |
|---|---|---|---|---|
| EPF `epf-baseline-2024-01` | KWSP; [general contribution overview](https://www.kwsp.gov.my/member/overview/contribution), accessed 2026-10-05 | Package dates 2024-01-01 through 2024-12-31; exact Third Schedule publication, row locator, and source checksum are not recorded | Provisional percentage baseline; not an official wage-table result | Obtain the official schedule applicable to each supported contribution month and category; transcribe exact rows, effective dates, rounding, and boundary fixtures |
| EPF `epf-baseline-2025-01` | KWSP; [general contribution overview](https://www.kwsp.gov.my/member/overview/contribution), accessed 2026-10-05 | Package starts 2025-01-01; no verified source locator or checksum establishes that this is a distinct official schedule period | Provisional estimate; no statutory approval | Establish the supported effective period from official dated evidence; do not extend this package by assumption |
| Resident income tax test fixture | Synthetic fixture in `test/core.test.mjs`; no government source | Test-only; no assessment year or official locator | Not a production rule; governed tax calculation fails closed for unapproved or incomplete schedules | Replace only with a dated LHDN schedule after authorized review; retain the synthetic fixture labelled test-only if useful |
| SOCSO / EIS, PCB / MTD, SST, property stamp duty, RPGT, BNM FX, JKDM FX | Official authorities are listed by topic in [feature-roadmap.md](feature-roadmap.md#malaysian-compliance-governance-and-sources) | No production rule package is bundled | Blocked in `CALCULATOR_CATALOG` | Add a separate record only after source, effective dates, assumptions, table locator, rounding, approval evidence, and boundary tests are available |
| Loans, affordability, savings, fixed deposit, unit conversions | User-entered scenario inputs or fixed mathematical conversion factors | Not statutory rule packages | User-scenario or generic calculation; no bank product or government determination is implied | Preserve assumption labels and do not add undated product defaults |

## Required record for an enabled statutory package

Create a new immutable record for each effective period. Do not edit a
previously released package in place.

| Field | Requirement |
|---|---|
| Package identity | Stable ID, calculator, version, jurisdiction, and supersedes link where applicable |
| Authority | Named official authority; a bank source is not statutory authority |
| Source | Exact title, canonical URL, publication/version, access date, and page/table/paragraph locator |
| Effective period | Verified inclusive start/end dates and the date basis used by the calculator |
| Rule content | Transcribed formula or schedule, supported categories, exclusions, and assumptions |
| Rounding | Explicit unit, intermediate rounding order, final rounding, and boundary fixtures |
| Evidence | Retained source snapshot or checksum where permitted; golden fixtures with source locators |
| Review | Implementer plus authorized Malaysian tax/payroll/legal reviewer, role, date, findings, and approval evidence |
| Release state | Draft, reviewed, approved, or retired; only approved packages may be labelled approved in product copy |

The checksum must identify the exact source artifact or canonical rule payload
and its hashing procedure must be documented. A 64-character value without a
defined input and process is not adequate provenance evidence.

## Review roles

- **Rule implementer:** transcribes the source and authors deterministic tests.
- **Authorized statutory reviewer:** qualified Malaysian tax, payroll, legal,
  or regulatory reviewer for the specific rule scope; checks source reading,
  supported cases, effective dates, and rounding.
- **Independent test reviewer:** verifies golden fixtures and boundary cases
  against the approved source record.
- **Security/privacy reviewer:** reviews sensitive inputs, local storage,
  exports, retention, and logging.
- **Product owner:** accepts the supported product scope and release gate; this
  does not replace statutory review.

No authorized statutory reviewer or approved production rule package is
currently recorded in this repository.

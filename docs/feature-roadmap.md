# Calculator Feature Roadmap

## Product direction

Malaysia Calculator will grow from its governed EPF estimate into a tabbed, local-first suite for Malaysian personal-finance planning. The proposed tabs are Tax & Payroll, Property, Loans, Affordability, Savings, Fixed Deposit, and Conversions. Every result remains an estimate with an inspectable formula, dated assumptions, rule-package identity, source metadata, and warnings.

This roadmap is a planning baseline, not statutory approval. No statutory calculator may ship as production-ready until an authorised reviewer approves its scope, official sources, effective dates, tables, category handling, and rounding. Bank material may illustrate a scenario only; a bank rate must never become an undated default or a substitute for an official rule.

## Navigation and scope

| Tab | Initial calculators | Later scope | Explicit non-goals |
| --- | --- | --- | --- |
| Tax & Payroll | EPF, SOCSO, EIS, monthly net pay, annual resident income-tax estimate | LHDN PCB/MTD after its specification is approved; non-resident and special categories | Filing, payment, payroll submission, employer compliance certification |
| Property | Cash required, transfer instrument stamp-duty estimate, loan agreement stamp-duty estimate | RPGT estimate after legal review; state-specific costs | Valuation, conveyancing advice, title search, eligibility decision |
| Loans | Reducing-balance instalment, amortisation, rate-change stress cases | Product-specific fees and Islamic financing only after product/legal review | Credit approval, quotation, recommendation, early-settlement determination |
| Affordability | User-defined debt-service ratio, maximum payment, indicative principal range | Household budget scenarios and rate shocks | A universal approval threshold or prediction of lender decisions |
| Savings | Simple interest, compound growth, recurring contribution projection | Goal-date and inflation scenarios | Guaranteed return or investment advice |
| Fixed Deposit | Principal, tenure, board rate, maturity value | Product-specific payout and premature-withdrawal rules after source review | Live offer comparison, automatic renewal promise, PIDM eligibility determination |
| Conversions | BNM reference conversion and JKDM import/customs conversion | Historical comparison and export/customs workflows | Tradable quote, remittance quote, card settlement amount |

The tab route and calculator state must be deep-linkable. Switching tabs must preserve valid unsaved inputs for the session without mixing rule versions between calculators.

## Formula plan

All money enters the engine as integer sen. Rates use integers with an explicit scale, such as basis points or parts per million. Decimal parsing, compounding, and division use deterministic integer or decimal-safe routines; JavaScript binary floating-point values must not be the source of a posted monetary result. Each formula declares when intermediate values and the final result are rounded.

### Tax and payroll

The annual income-tax estimator will use a versioned LHDN rate-band table rather than rates embedded in UI code:

```text
chargeableIncome = max(0, aggregateIncome - approvedDeductions - approvedReliefs)
taxBeforeRebate = sum(max(0, min(chargeableIncome, bandUpper) - bandLower) * bandRate)
taxPayable = max(0, taxBeforeRebate - approvedRebates + approvedAdditionalTax)
```

The engine must preserve the distinction between assessment year, calendar/payment date, residence status, income type, relief eligibility, rebate eligibility, and tax already paid. A monthly planning amount may be `remainingEstimatedTax / remainingPayPeriods`; it must not be labelled PCB or MTD.

Payroll composes independently governed statutory lines:

```text
netPay = grossCashPay + taxableAllowances + nonTaxableCashAdjustments
         - employeeEPF - employeeSOCSO - employeeEIS
         - approvedPCB - otherUserDeductions
employerCost = grossCashPay + employerEPF + employerSOCSO + employerEIS
```

EPF must select the applicable KWSP Third Schedule row by effective month, wage, age, citizenship/member category, and other approved category fields. Exact percentage calculation is not permitted where the official schedule requires table lookup; KWSP currently states that exact percentages are permitted only for wages exceeding RM20,000, with cents rounded up to the next ringgit [S3]. SOCSO and EIS must select official contribution-schedule entries, including the RM6,000 wage ceiling effective 1 October 2024 [S4]. PCB remains blocked until the applicable LHDN computerized calculation specification, remuneration definitions, deduction sequence, cumulative fields, additional remuneration treatment, zakat/rebate handling, and rounding are approved [S2].

### Property

The initial cash planner separates purchase price, financing, statutory instruments, and user-entered professional/disbursement estimates:

```text
downPayment = purchasePrice - approvedLoanPrincipal
transferDuty = progressiveBands(dutiableValue, transferDutyRule)
loanInstrumentDuty = chargeableLoanAmount * approvedLoanInstrumentRate
cashRequired = downPayment + transferDuty + loanInstrumentDuty
               + userLegalEstimate + userValuationEstimate + otherUserCosts
```

`dutiableValue`, exemptions, remissions, instrument type, purchaser profile, and effective execution date are legal inputs, not inferred defaults. Transfer and loan instrument duty rules must be transcribed from the Stamp Act and current LHDN material, then legally reviewed before release [S6].

RPGT is deferred behind a separate approval gate. Its eventual calculation model is:

```text
disposalPrice = consideration - permittedDisposalCosts
acquisitionPrice = considerationPaid + permittedAcquisitionCosts
chargeableGain = max(0, disposalPrice - acquisitionPrice - permittedExemptions)
RPGTEstimate = chargeableGain * approvedCategoryAndHoldingPeriodRate
```

The implementation must use the statute’s defined acquisition/disposal adjustments in formula steps and user-facing explanations. No RPGT result ships until LHDN legal guidance, category rules, holding-period boundaries, exemptions, no-gain/no-loss cases, and effective dates are approved [S7].

### Loans

For a conventional reducing-balance illustration with principal `P`, monthly rate `i`, and payment count `n`:

```text
payment = P * i * (1 + i)^n / ((1 + i)^n - 1)
when i = 0: payment = P / n
interestForPeriod = openingBalance * periodicRate
principalForPeriod = payment - interestForPeriod
closingBalance = openingBalance - principalForPeriod
```

The final instalment absorbs deterministic rounding residue. Daily-rest and monthly-rest products require separate strategies. A floating retail scenario stores `effectiveLendingRate = SBR + contractualSpread`; BNM states that SBR is linked solely to OPR and applies to new retail floating-rate loans from 1 August 2022 [S5]. Existing BR/BLR products and changes caused by borrower credit-risk terms must not be silently mapped to a new-loan SBR model.

Rates, fees, lock-ins, redraw rules, compounding conventions, and payment dates are user inputs unless a dated product example explicitly supplies them. The output must compare effective lending rates and show total repayment, while directing users to the lender’s current Product Disclosure Sheet as BNM recommends [S5].

### Affordability

Affordability is a scenario, not an approval score:

```text
DSR = monthlyDebtCommitments / selectedMonthlyIncomeBasis * 100
availablePayment = max(0, userDSRLimit * selectedMonthlyIncomeBasis - existingCommitments)
indicativePrincipal = availablePayment * ((1 + i)^n - 1) / (i * (1 + i)^n)
```

Gross and net income bases must be separate choices. The user supplies the DSR limit; the product must state that BNM does not publish one universal consumer approval threshold and that lenders apply their own policies and credit assessment. Stress cases recalculate payment and DSR at user-selected rate increases, never implying the stressed rate predicts future OPR decisions.

### Savings

```text
simpleInterest = principal * annualRate * timeInYears
compoundBalance = principal * (1 + periodicRate)^periodCount
recurringBalance = contribution * (((1 + periodicRate)^periodCount - 1) / periodicRate)
```

Recurring contributions require timing (`start` or `end` of period). A zero-rate branch returns principal plus contributions. Results separate user contributions from growth, state whether the rate is nominal or effective, and identify compounding frequency. Inflation-adjusted values remain later scope and require a user-entered rate plus a clear assumption.

### Fixed deposit

The generic FD estimator uses a user-entered or dated-example board rate:

```text
interest = principal * annualRate * dayCount / dayCountBasis
maturityValue = principal + interest
```

A month-based product may use `tenureMonths / 12` only when its disclosure supports that convention. Compounding, periodic interest payout, tiering, campaign eligibility, tax treatment, premature withdrawal, and renewal are separate product terms. The generic calculator defaults to no compounding and no premature-withdrawal estimate.

Permitted examples are snapshots, not defaults. Maybank lists a 12-month conventional fixed-deposit board rate of 1.90% p.a. effective 21 July 2026 [B1]. CIMB lists conventional FD board rates effective 19 June 2026 [B2]. Every example card must show institution, product, effective date, access date, URL, and “illustration only; verify the current bank disclosure.”

### Conversions

The BNM calculator must preserve quote direction and unit size:

```text
MYR = foreignAmount / quoteUnit * MYRPerQuoteUnit
foreignAmount = MYR / MYRPerQuoteUnit * quoteUnit
```

Currencies quoted per 100 units, such as values labelled `JPY100` or `HKD100`, use `quoteUnit = 100`; ordinary per-unit quotes use `quoteUnit = 1`. The user chooses BNM session, rate type, quote direction, and date where available. BNM describes its published series as Kuala Lumpur interbank foreign-exchange-market rates at 0900, 1200, and 1700, with selected commercial-bank counter rates at 1130 [S8]. It is a reference result, not an executable retail quote.

JKDM customs conversion is a separate mode:

```text
customsValueMYR = customsForeignValue * JKDMRateForCurrencyAndEffectiveWeek
```

The rate package must identify the JKDM effective date range. JKDM states that customs value is calculated in ringgit using the exchange rate issued by the Director General [S10]. A BNM rate must never substitute for a JKDM rate in customs mode.

## Rule and result data models

The shared model extends the current governed rule boundary while keeping calculator-specific parameters typed:

```ts
type Money = { amountMinor: bigint; currency: "MYR" | string };
type ScaledRate = { value: bigint; scale: bigint; basis: "annual" | "periodic" };

type SourceRecord = {
  authority: "LHDN" | "KWSP" | "PERKESO" | "BNM" | "JKDM" | "BANK_EXAMPLE";
  title: string;
  url: string;
  publishedOn?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  accessedOn: string;
  locator?: string;
};

type ApprovalRecord = {
  status: "draft" | "reviewed" | "approved" | "retired";
  reviewedOn?: string;
  reviewer?: string;
  role?: string;
  evidence?: string;
};

type RulePackage<T> = {
  id: string;
  calculator: string;
  jurisdiction: "MY";
  version: string;
  effectiveFrom: string;
  effectiveTo?: string;
  parameters: T;
  rounding: RoundingPolicy[];
  assumptions: string[];
  supported: string[];
  excluded: string[];
  sources: SourceRecord[];
  approval: ApprovalRecord;
  supersedes?: string;
  checksum: string;
};
```

A calculation request records calculator ID, schema version, rule date, locale, inputs, and optional scenario values. A result records exact input echo, selected rule-package IDs/checksums, output money, formula steps, rounding events, warnings, source references, and calculation timestamp. Saved scenarios store no sensitive identity data by default and must not mutate when a current rule changes; rerunning against a newer package creates a new result.

Bank examples use a separate `ExampleSnapshot` model with `institution`, `product`, `effectiveOn`, `accessedOn`, `sourceUrl`, quoted terms, and expiry/stale state. They cannot satisfy a `RulePackage` statutory source requirement.

## Governance and change control

1. One rule package owns each formula or table for an effective interval; UI components never duplicate rates.
2. Sources must be official LHDN, KWSP, PERKESO, BNM, or JKDM material for statutory and regulatory behaviour. Bank-owned pages or Product Disclosure Sheets are allowed only for dated examples.
3. Every source records title, URL, publication/effective date where available, access date, and a page/table/section locator. Downloaded evidence is checksum-recorded when licensing and repository policy permit retention.
4. Historical versions remain immutable and reproducible. A correction creates a superseding version and documents whether prior results were affected.
5. A rule-package validator rejects gaps or overlaps, missing effective dates, missing source metadata, unsupported rate scales, invalid bands, incomplete rounding policy, and non-approved production packages.
6. Two-person review applies to statutory packages: an implementer transcribes the rule and an authorised Malaysian tax/payroll/legal reviewer approves it. Financial-product examples require a second maintainer review but never receive statutory status.
7. A scheduled source review marks packages stale without silently changing calculations. Urgent statutory changes may block new calculations while historical reproduction remains available.
8. Results display “estimate,” rule date/version, assumptions, exclusions, source links, and stale/provisional warnings. No wording may claim LHDN, KWSP, PERKESO, BNM, JKDM, or bank endorsement.

## UX and accessibility

The desktop layout uses a persistent tab list; small screens use a horizontally scrollable tab list with visible focus and selected states. Each calculator follows the same order: purpose and status, inputs, primary result, breakdown, assumptions/warnings, source and rule details, then print/export.

Inputs use Malaysian examples without pre-filling misleading personal values. Currency fields accept comma grouping but normalise before calculation; rate fields distinguish `% p.a.`, basis points, and periodic rates. Dates explain whether they mean assessment year, wage month, instrument execution date, rate date, or customs effective week.

Results update only after explicit calculation or a clearly announced recalculation. Validation errors identify the field and preserve other entries. Tables have text equivalents; charts are optional enhancements. Keyboard operation, logical focus order, labelled controls, `aria-live` result summaries, WCAG 2.2 AA contrast, reduced-motion support, 200% zoom, print layout, and English/Bahasa-ready message keys are release requirements.

A status badge uses plain text: Approved rules, Provisional rules, Historical rules, Dated example, or User scenario. “Approved rules” means internal release approval against cited material, not approval by the named authority.

## Test strategy

| Layer | Required coverage |
| --- | --- |
| Money and rate primitives | Parse/format round trips, negative/zero limits, very large values, rate scales, every rounding mode, no unsafe-number path |
| Rule selection | Exact effective boundaries, gaps, overlaps, historical selection, future/stale packages, checksum stability |
| Progressive bands | Below/at/above every threshold, empty bands, final open band, relief/rebate floors |
| Official schedules | Golden cases for every KWSP/PERKESO category and wage boundary, table-row transitions, ceilings, age and citizenship transitions |
| Loans and savings | Zero rate, one period, long tenure, final-payment residue, recurring timing, compounding frequencies, stress-rate changes |
| Property | Every duty band edge, exemption/remission flags, loan amount boundaries, RPGT holding-period dates once approved |
| Conversions | Both quote directions, per-unit/per-100 units, missing dates/currencies, BNM versus JKDM mode isolation |
| Data governance | Schema validation, source/effective/access dates, approval role, no bank example accepted as statutory authority |
| UI and accessibility | Keyboard tabs, focus, error association, screen-reader result announcement, mobile widths, 200% zoom, print/export |
| Regression and mutation | Published official examples where available, reviewer-approved fixtures, mutation tests for band comparators and rounding |

Golden fixtures must include source ID, locator, effective date, expected intermediate lines, and reviewer approval. A copied online calculator result without official traceability is not a golden fixture. Property-based tests check invariants such as non-negative tax after rebates, amortisation balance convergence, monotonic compound growth for non-negative rates, and conversion round-trip tolerance within declared rounding.

## Delivery phases and acceptance gates

### Phase 0 — Rule research and architecture

Create calculator schemas, source registry, approval roles, rounding vocabulary, and UX information architecture. Transcribe no production rule until its source and effective interval are known.

Gate: all intended MVP calculators have owned scope, formula specification, source record, unresolved-approval entry, test fixture plan, and named reviewer role. Any statutory package remains `draft`.

### Phase 1 — Shared engine and tab shell

Generalise integer-sen primitives, scaled rates, formula traces, rule selection, result metadata, routing, tab state, and accessibility patterns. Preserve the current EPF behaviour and historical reproducibility.

Gate: `pnpm check` passes; primitive and governance branch coverage meets the repository threshold adopted in Phase 0; no calculator-specific rate appears in UI code; keyboard and screen-reader smoke tests pass.

### Phase 2 — Tax and payroll

Replace the percentage-only EPF baseline with approved Third Schedule lookups, then add PERKESO SOCSO/EIS and annual resident tax. Add PCB only after its separate approval is complete.

Gate: authorised reviewers approve each effective rule package and golden fixture set; every official table boundary passes; net pay reconciles from displayed lines; unsupported categories fail closed with an explanation.

### Phase 3 — Loans, affordability, savings, and FD

Ship generic user-input scenarios first. Add dated bank examples through isolated snapshots and stale-state handling.

Gate: zero-rate and rounding branches pass; amortisation reconciles to principal and final balance; no universal lender threshold is implied; every bank example has institution/product/effective/access dates and cannot become a default.

### Phase 4 — Property and conversions

Ship approved stamp-duty scope, BNM reference conversion, and JKDM customs mode. RPGT remains disabled until its approval closes.

Gate: legal review approves instrument assumptions and effective rules; BNM quote units/directions pass; JKDM weekly effective-range selection passes; reference and customs modes cannot share a rate package.

### Phase 5 — Release hardening

Complete localisation, offline update behaviour, stale-rule blocking, export, privacy review, performance budgets, and release operations.

Gate: all enabled statutory calculators have `approved` packages; unresolved items are disabled rather than hidden; full check/build, accessibility, mobile, offline, and historical-reproduction suites pass; release notes list rule IDs and evidence dates.

## Unresolved statutory approvals

| Area | Approval required before enablement | Current disposition |
| --- | --- | --- |
| EPF | KWSP Third Schedule tables, October 2025 category changes, age/citizenship/member definitions, wage components, >RM20,000 method, next-ringgit rounding | Current percentage estimator remains provisional; production payroll use blocked |
| SOCSO | PERKESO Act 4 schedule rows, insured-person categories, wage definition, RM6,000 ceiling and effective month, age/foreign/domestic-worker branches | Not implemented; blocked |
| EIS | PERKESO Act 800 schedule rows, eligibility/exclusions, wage definition, RM6,000 ceiling and effective month | Not implemented; blocked |
| Annual income tax | Assessment-year resident bands, reliefs, deductions, rebates, rounding, residence and special-category treatment | Resident baseline pending tax reviewer approval |
| PCB/MTD | Applicable LHDN computerized specification, cumulative and additional-remuneration methods, zakat, prior deductions, rounding and employer fields | Separate feature flag; blocked |
| Stamp duty | Dutiable value, instrument classification, progressive bands, loan instrument duty, exemptions/remissions, execution-date transition rules | Legal review required; blocked |
| RPGT | Defined acquisition/disposal prices, incidental costs, exemptions, entity/citizenship categories, holding periods, loss treatment and effective dates | Deferred; blocked |
| Loan disclosures | Interest basis, day/rest convention, SBR/BR/BLR mapping, fee inclusion, Islamic financing terminology, PDS presentation | Generic mathematics only until product/legal review |
| Affordability | Income basis wording and non-endorsement of any DSR threshold | Compliance/content review required |
| FD | Day-count/tenure convention, payout, compounding, premature withdrawal, renewal and PIDM wording per product | Generic user-input estimate; product snapshots reviewed separately |
| BNM conversion | Session/rate-type meanings, quote direction, quote units, holiday/missing-date policy and permitted presentation | Data/reviewer approval required |
| JKDM conversion | Import/customs use case, Director General rate semantics, weekly effective range, currency precision and historical retention | Customs mode blocked pending customs-domain review |

An unresolved approval is a release blocker for that scope, not permission to choose a conservative assumption. The application must disable the affected calculator or narrow it to an explicitly approved subset.

## Sources and dated examples

Access dates below are 5 October 2026. Maintainers must refresh metadata during implementation and before release.

- **[S1] LHDN**, Tax Brochure by year, including 2025 individual and stamp-duty material: <https://www.hasil.gov.my/en/eduzone/tax-brochure/>.
- **[S2] LHDN**, e-PCB Plus / PCB Calculator (year-specific official calculation surface): <https://calcpcbplus.hasil.gov.my/>.
- **[S3] KWSP**, EPF Contribution Eligibility and Rates; Third Schedule links and October 2025 effective note: <https://www.kwsp.gov.my/en/member/overview/contribution>.
- **[S4] PERKESO**, Contribution Rate; Act 4 and Act 800 schedules and RM6,000 ceiling effective 1 October 2024: <https://perkeso.gov.my/?view=article&id=800&catid=184>.
- **[S5] BNM**, Consumer Guide on the Revised Reference Rate Framework, updated 12 August 2022: <https://www.bnm.gov.my/documents/20124/938039/Consumer+Guide_RRF_EN.pdf>.
- **[S6] LHDN**, Stamp Duty FAQ and effective-law notices: <https://stamps.hasil.gov.my/stamps/main/faq>.
- **[S7] LHDN**, RPGT guidelines index: <https://www.hasil.gov.my/en/perundangan/garis-panduan/>.
- **[S8] BNM**, Exchange Rates, session/rate/quote controls and historical series: <https://www.bnm.gov.my/exchange-rates?p_p_id=bnm_exchange_rate_display_portlet>.
- **[S9] JKDM**, Import exchange rates with effective date ranges: <https://webcor.customs.gov.my/cgi-bin/exchange.cgi>.
- **[S10] JKDM**, Customs valuation guidance; conversion based on the exchange rate issued by the Director General: <https://www.customs.gov.my/ms/prosedur/perkhidmatan-teknik>.
- **[B1] Maybank**, Fixed Deposit Account board rates, effective 21 July 2026: <https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/accounts/fixed_deposits/fixed_deposit_account.page>.
- **[B2] CIMB**, Fixed Deposit board rates, effective 19 June 2026: <https://www.cimb.com.my/en/business/help-and-support/rates-charges/interest-rates-charges/interest-rates/fixed-deposit.html>.
- **[B3] Hong Leong Bank**, reference rates, including SBR effective 14 July 2025; use only with a contemporaneous product disclosure: <https://www.hlb.com.my/en/personal-banking/help-support/interest-rates/reference-rate.html>.

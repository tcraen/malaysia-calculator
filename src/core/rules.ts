import { isValidIsoDate } from './dates.js';
import { parsePercent, PPM, sen } from './money.js';
import type { RulePackageValidationIssue, RuleVersion } from './types.js';

const kwspSource = {
  title: 'KWSP Mandatory Contribution / Who Can Contribute',
  url: 'https://www.kwsp.gov.my/member/overview/contribution',
  accessedOn: '2026-10-05',
} as const;

const sharedAssumptions = [
  'This is a planning estimate based on percentage rates, not an official KWSP contribution determination.',
  'The official Third Schedule wage table may produce different ringgit amounts at individual wage bands.',
  'Gross monthly wage is treated as the contribution wage and no voluntary top-up, arrears, or special category is included.',
  'The below-60 employee/employer rates are 11% and 13% at or below RM5,000, then 11% and 12% above RM5,000.',
  'For age 60 and above, this baseline uses 5.5% employee contribution and RM5.00 employer contribution as shown in KWSP guidance.',
  'Age is entered as a whole-year member age; date-of-birth and contribution-period age calculations are not supported.',
] as const;

const sharedScope = {
  supported: [
    'Monthly EPF planning estimate from gross monthly wage, whole-year age, and effective date.',
    'Baseline member branches for ages 16–59 and ages 60–100.',
    'The effective-date packages listed in this rule catalog.',
  ],
  excluded: [
    'Official KWSP Third Schedule wage-table determination or payroll filing.',
    'SOCSO, EIS, PCB, voluntary top-ups, arrears, special member categories, and payroll-period nuances.',
    'Date-of-birth based age determination or any member status not represented by the baseline inputs.',
  ],
} as const;

export const EPF_RULES: readonly RuleVersion[] = [
  {
    id: 'epf-baseline-2024-01',
    calculator: 'epf-estimate',
    effectiveFrom: '2024-01-01',
    effectiveTo: '2024-12-31',
    status: 'historical',
    source: kwspSource,
    assumptions: sharedAssumptions,
    review: {
      reviewedOn: '2026-10-05',
      reviewer: 'calculator-foundation',
      note: 'Retained as a reproducible 2024 rule-package snapshot; no statutory change is inferred from this package boundary.',
      status: 'provisional',
    },
    scope: sharedScope,
    rounding: { method: 'half-up-to-sen', unit: 'sen' },
    employeeUnder60Rate: 11,
    employerUnder60BelowOrAtThresholdRate: 13,
    employerUnder60AboveThresholdRate: 12,
    wageThresholdRinggit: 5000,
    employee60PlusRate: 5.5,
    employer60PlusFixedSen: sen(500),
  },
  {
    id: 'epf-baseline-2025-01',
    calculator: 'epf-estimate',
    effectiveFrom: '2025-01-01',
    status: 'current',
    source: kwspSource,
    assumptions: sharedAssumptions,
    review: {
      reviewedOn: '2026-10-05',
      reviewer: 'calculator-foundation',
      note: 'Current baseline package; verify against the latest official Third Schedule before production payroll use.',
      status: 'provisional',
    },
    scope: sharedScope,
    rounding: { method: 'half-up-to-sen', unit: 'sen' },
    employeeUnder60Rate: 11,
    employerUnder60BelowOrAtThresholdRate: 13,
    employerUnder60AboveThresholdRate: 12,
    wageThresholdRinggit: 5000,
    employee60PlusRate: 5.5,
    employer60PlusFixedSen: sen(500),
  },
];

function nonEmpty(value: string): boolean {
  return value.trim().length > 0;
}

export function validateRulePackages(rules: readonly RuleVersion[]): readonly RulePackageValidationIssue[] {
  const issues: RulePackageValidationIssue[] = [];
  const ids = new Set<string>();

  for (const rule of rules) {
    const percentages = [
      rule.employeeUnder60Rate, rule.employerUnder60BelowOrAtThresholdRate,
      rule.employerUnder60AboveThresholdRate, rule.employee60PlusRate,
    ];
    if (percentages.some((rate) => {
      const ppm = parsePercent(String(rate));
      return ppm === null || ppm > PPM;
    })) {
      issues.push({ ruleId: rule.id, code: 'invalid-rate', message: 'Rates must be from 0 to 100 percent with at most four decimal places.' });
    }
    if (!Number.isSafeInteger(rule.wageThresholdRinggit * 100) || rule.wageThresholdRinggit < 0 ||
        !Number.isSafeInteger(rule.employer60PlusFixedSen) || rule.employer60PlusFixedSen < 0) {
      issues.push({ ruleId: rule.id, code: 'invalid-money-parameter', message: 'Rule money parameters must be non-negative safe integer sen.' });
    }
    if (rule.rounding.method !== 'half-up-to-sen' || rule.rounding.unit !== 'sen') {
      issues.push({ ruleId: rule.id, code: 'unsupported-rounding', message: 'This engine supports only half-up rounding to sen.' });
    }
    if (!nonEmpty(rule.id)) issues.push({ code: 'missing-id', message: 'Every rule package must have a non-empty ID.' });
    if (ids.has(rule.id)) issues.push({ ruleId: rule.id, code: 'duplicate-id', message: `Rule package ID ${rule.id} is duplicated.` });
    ids.add(rule.id);

    if (!isValidIsoDate(rule.effectiveFrom)) issues.push({ ruleId: rule.id, code: 'invalid-effective-from', message: 'Rule effectiveFrom must be a valid ISO date.' });
    if (rule.effectiveTo !== undefined && !isValidIsoDate(rule.effectiveTo)) issues.push({ ruleId: rule.id, code: 'invalid-effective-to', message: 'Rule effectiveTo must be a valid ISO date.' });
    if (rule.effectiveTo !== undefined && isValidIsoDate(rule.effectiveFrom) && isValidIsoDate(rule.effectiveTo) && rule.effectiveTo < rule.effectiveFrom) {
      issues.push({ ruleId: rule.id, code: 'reversed-effective-range', message: 'Rule effectiveTo cannot be before effectiveFrom.' });
    }

    if (!nonEmpty(rule.source.title) || !nonEmpty(rule.source.url) || !isValidIsoDate(rule.source.accessedOn)) {
      issues.push({ ruleId: rule.id, code: 'incomplete-source-metadata', message: 'Rule source metadata must include title, URL, and accessedOn.' });
    } else {
      try {
        const url = new URL(rule.source.url);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('unsupported protocol');
      } catch {
        issues.push({ ruleId: rule.id, code: 'invalid-source-url', message: 'Rule source URL must be an absolute HTTP(S) URL.' });
      }
    }

    if (!nonEmpty(rule.review.reviewedOn) || !isValidIsoDate(rule.review.reviewedOn) || !nonEmpty(rule.review.reviewer) || !nonEmpty(rule.review.note)) {
      issues.push({ ruleId: rule.id, code: 'incomplete-review-metadata', message: 'Rule review metadata must include reviewedOn, reviewer, and note.' });
    }
    if (!['provisional', 'approved', 'retired'].includes(rule.review.status)) {
      issues.push({ ruleId: rule.id, code: 'invalid-review-status', message: 'Rule review status must be provisional, approved, or retired.' });
    }
    if (rule.assumptions.length === 0 || rule.scope.supported.length === 0 || rule.scope.excluded.length === 0) {
      issues.push({ ruleId: rule.id, code: 'incomplete-scope-metadata', message: 'Rule packages must declare assumptions, supported scope, and excluded scope.' });
    }
  }

  const datedRules = rules.filter((rule) => isValidIsoDate(rule.effectiveFrom) && (rule.effectiveTo === undefined || isValidIsoDate(rule.effectiveTo)))
    .slice()
    .sort((left, right) => left.effectiveFrom.localeCompare(right.effectiveFrom));
  for (let leftIndex = 0; leftIndex < datedRules.length; leftIndex += 1) {
    const left = datedRules[leftIndex];
    if (!left) continue;
    for (let rightIndex = leftIndex + 1; rightIndex < datedRules.length; rightIndex += 1) {
      const right = datedRules[rightIndex];
      if (right && right.effectiveFrom <= (left.effectiveTo ?? '9999-12-31')) {
        issues.push({ ruleId: right.id, code: 'overlapping-effective-range', message: `Rule package ${right.id} overlaps ${left.id}.` });
      }
    }
  }

  return issues;
}

export const EPF_RULE_VALIDATION_ISSUES = validateRulePackages(EPF_RULES);

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysSince(date: string, today: string): number {
  return Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
}

export function getRuleWarnings(rule: RuleVersion, asOf: string, today = todayIso()): readonly { code: string; message: string }[] {
  const warnings: { code: string; message: string }[] = [];
  if (asOf > today) warnings.push({ code: 'future-date', message: `The selected effective date ${asOf} is in the future relative to today (${today}).` });
  if (rule.status === 'historical') warnings.push({ code: 'historical-rule', message: 'A historical rule package was selected to preserve reproducibility.' });
  if (rule.review.status !== 'approved') warnings.push({ code: 'review-pending', message: `Rule review status is ${rule.review.status}; external approval is still required before production payroll use.` });
  if (daysSince(rule.review.reviewedOn, today) > 365 || daysSince(rule.source.accessedOn, today) > 365) {
    warnings.push({ code: 'stale-rule', message: 'Rule review or source access metadata is more than one year old; re-verify the official guidance.' });
  }
  return warnings;
}

export function selectRule(asOf: string, rules: readonly RuleVersion[] = EPF_RULES): RuleVersion | null {
  if (!isValidIsoDate(asOf) || validateRulePackages(rules).length > 0) return null;
  const candidates = rules.filter((rule) => rule.effectiveFrom <= asOf && (!rule.effectiveTo || asOf <= rule.effectiveTo));
  return candidates.sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ?? null;
}

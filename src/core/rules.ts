import { sen } from './money.js';
import type { RuleVersion } from './types.js';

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
] as const;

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
    },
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
    },
    rounding: { method: 'half-up-to-sen', unit: 'sen' },
    employeeUnder60Rate: 11,
    employerUnder60BelowOrAtThresholdRate: 13,
    employerUnder60AboveThresholdRate: 12,
    wageThresholdRinggit: 5000,
    employee60PlusRate: 5.5,
    employer60PlusFixedSen: sen(500),
  },
];

export function selectRule(asOf: string, rules: readonly RuleVersion[] = EPF_RULES): RuleVersion | null {
  const candidates = rules.filter((rule) => rule.effectiveFrom <= asOf && (!rule.effectiveTo || asOf <= rule.effectiveTo));
  return candidates.sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ?? null;
}

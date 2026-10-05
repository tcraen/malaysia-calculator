export type Sen = number & { readonly __brand: 'sen' };

export type RuleVersion = {
  id: string;
  calculator: 'epf-estimate';
  effectiveFrom: string;
  effectiveTo?: string;
  status: 'current' | 'historical';
  source: {
    title: string;
    url: string;
    accessedOn: string;
  };
  assumptions: readonly string[];
  review: {
    reviewedOn: string;
    reviewer: string;
    note: string;
    status: 'provisional' | 'approved' | 'retired';
  };
  scope: {
    supported: readonly string[];
    excluded: readonly string[];
  };
  rounding: {
    method: 'half-up-to-sen';
    unit: 'sen';
  };
  employeeUnder60Rate: number;
  employerUnder60BelowOrAtThresholdRate: number;
  employerUnder60AboveThresholdRate: number;
  wageThresholdRinggit: number;
  employee60PlusRate: number;
  employer60PlusFixedSen: Sen;
};

export type RulePackageValidationIssue = {
  ruleId?: string;
  code: string;
  message: string;
};

export type EpfInput = {
  grossMonthlyWage: string;
  age: string;
  asOf: string;
};

export type ValidationIssue = {
  field: keyof EpfInput | 'rule';
  code: string;
  message: string;
  severity: 'error' | 'warning';
};

export type BreakdownLine = {
  id: string;
  label: string;
  formula: string;
  amount: Sen;
  kind: 'employee' | 'employer' | 'total' | 'input';
};

export type EpfEstimate = {
  ok: true;
  input: {
    grossMonthlyWage: Sen;
    age: number;
    asOf: string;
  };
  rule: RuleVersion;
  employeeContribution: Sen;
  employerContribution: Sen;
  totalContribution: Sen;
  breakdown: readonly BreakdownLine[];
  warnings: readonly ValidationIssue[];
} | {
  ok: false;
  issues: readonly ValidationIssue[];
};

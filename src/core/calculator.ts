import { addMoney, multiplyRate, parseRinggit, sen } from './money.js';
import { EPF_RULES, selectRule } from './rules.js';
import type { BreakdownLine, EpfEstimate, EpfInput, RuleVersion, Sen, ValidationIssue } from './types.js';

function issue(field: ValidationIssue['field'], code: string, message: string, severity: ValidationIssue['severity'] = 'error'): ValidationIssue {
  return { field, code, message, severity };
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (year === undefined || month === undefined || day === undefined) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validate(input: EpfInput): { wage: Sen; age: number; rule: RuleVersion; issues: ValidationIssue[] } | null {
  const issues: ValidationIssue[] = [];
  const wage = parseRinggit(input.grossMonthlyWage);
  if (wage === null) issues.push(issue('grossMonthlyWage', 'invalid-money', 'Enter a non-negative amount with up to two decimal places.'));
  else if ((wage as number) === 0) issues.push(issue('grossMonthlyWage', 'zero-wage', 'Monthly wage must be greater than RM0.00.'));

  const age = /^\d+$/.test(input.age.trim()) ? Number(input.age) : NaN;
  if (!Number.isInteger(age) || age < 16 || age > 100) issues.push(issue('age', 'invalid-age', 'Enter an age from 16 to 100.'));

  if (!isValidIsoDate(input.asOf)) {
    issues.push(issue('asOf', 'invalid-date', 'Use a valid date in YYYY-MM-DD format.'));
  }

  const rule = selectRule(input.asOf);
  if (!rule && issues.every((current) => current.field !== 'asOf')) {
    issues.push(issue('rule', 'unsupported-date', 'No governed EPF rule package covers this date.'));
  }
  if (issues.length || wage === null || !rule || !Number.isInteger(age)) return null;
  return { wage, age, rule, issues };
}

export function calculateEpfEstimate(input: EpfInput): EpfEstimate {
  const checked = validate(input);
  if (!checked) {
    const issues: ValidationIssue[] = [];
    const wage = parseRinggit(input.grossMonthlyWage);
    if (wage === null) issues.push(issue('grossMonthlyWage', 'invalid-money', 'Enter a non-negative amount with up to two decimal places.'));
    else if ((wage as number) === 0) issues.push(issue('grossMonthlyWage', 'zero-wage', 'Monthly wage must be greater than RM0.00.'));
    const age = /^\d+$/.test(input.age.trim()) ? Number(input.age) : NaN;
    if (!Number.isInteger(age) || age < 16 || age > 100) issues.push(issue('age', 'invalid-age', 'Enter an age from 16 to 100.'));
    if (!isValidIsoDate(input.asOf)) issues.push(issue('asOf', 'invalid-date', 'Use a valid date in YYYY-MM-DD format.'));
    if (issues.every((current) => current.field !== 'asOf') && !selectRule(input.asOf)) issues.push(issue('rule', 'unsupported-date', 'No governed EPF rule package covers this date.'));
    return { ok: false, issues };
  }

  const { wage, age, rule } = checked;
  const is60Plus = age >= 60;
  const employee = is60Plus ? multiplyRate(wage, 55, 1000) : multiplyRate(wage, rule.employeeUnder60Rate);
  const employer = is60Plus
    ? rule.employer60PlusFixedSen
    : multiplyRate(wage, wage as number <= rule.wageThresholdRinggit * 100 ? rule.employerUnder60BelowOrAtThresholdRate : rule.employerUnder60AboveThresholdRate);
  const total = addMoney(employee, employer);
  const employerRate = wage as number <= rule.wageThresholdRinggit * 100 ? rule.employerUnder60BelowOrAtThresholdRate : rule.employerUnder60AboveThresholdRate;
  const warnings: ValidationIssue[] = [
    issue('rule', 'estimate', 'Estimate only: the official KWSP Third Schedule wage table may differ from percentage arithmetic.', 'warning'),
    issue('rule', 'verify-source', `Rule package ${rule.id} was selected for ${input.asOf}; verify current official guidance before payroll use.`, 'warning'),
  ];
  if (rule.status === 'historical') warnings.push(issue('rule', 'historical-rule', 'A historical rule package was selected to preserve reproducibility.', 'warning'));
  if (!is60Plus && (wage as number) === rule.wageThresholdRinggit * 100) warnings.push(issue('grossMonthlyWage', 'threshold-boundary', `RM${rule.wageThresholdRinggit.toLocaleString()} is included in the lower employer-rate band for this estimate.`, 'warning'));

  const breakdown: BreakdownLine[] = [
    { id: 'wage', label: 'Gross monthly wage', formula: 'Input', amount: wage, kind: 'input' },
    { id: 'employee', label: 'Employee EPF share', formula: is60Plus ? 'Wage × 5.5%' : `Wage × ${rule.employeeUnder60Rate}%`, amount: employee, kind: 'employee' },
    { id: 'employer', label: 'Employer EPF share', formula: is60Plus ? 'Fixed RM5.00 baseline assumption' : `Wage × ${employerRate}%`, amount: employer, kind: 'employer' },
    { id: 'total', label: 'Total EPF contribution', formula: 'Employee share + employer share', amount: total, kind: 'total' },
  ];
  return { ok: true, input: { grossMonthlyWage: wage, age, asOf: input.asOf }, rule, employeeContribution: employee, employerContribution: employer, totalContribution: total, breakdown, warnings };
}

export { EPF_RULES, selectRule, sen };

import { isValidIsoDate } from './dates.js';
import { addMoney, multiplyRate, parsePercent, parseRinggit, PPM, sen } from './money.js';
import { EPF_RULES, EPF_RULE_VALIDATION_ISSUES, getRuleWarnings, selectRule } from './rules.js';
import type { BreakdownLine, EpfEstimate, EpfInput, RuleVersion, Sen, ValidationIssue } from './types.js';

function issue(field: ValidationIssue['field'], code: string, message: string, severity: ValidationIssue['severity'] = 'error'): ValidationIssue {
  return { field, code, message, severity };
}

function percentageOf(amount: Sen, percent: number): Sen {
  const ppm = parsePercent(String(percent));
  if (ppm === null || ppm > PPM) throw new Error('Invalid governed percentage.');
  return multiplyRate(amount, Number(ppm), Number(PPM));
}

function validate(input: EpfInput): { wage: Sen | null; age: number; rule: RuleVersion | null; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  const wage = parseRinggit(input.grossMonthlyWage);
  if (wage === null) issues.push(issue('grossMonthlyWage', 'invalid-money', 'Enter a non-negative amount with up to two decimal places.'));
  else if ((wage as number) === 0) issues.push(issue('grossMonthlyWage', 'zero-wage', 'Monthly wage must be greater than RM0.00.'));

  const age = /^\d+$/.test(input.age.trim()) ? Number(input.age) : NaN;
  if (!Number.isInteger(age) || age < 16 || age > 100) issues.push(issue('age', 'invalid-age', 'Enter an age from 16 to 100.'));

  const validDate = isValidIsoDate(input.asOf);
  if (!validDate) issues.push(issue('asOf', 'invalid-date', 'Use a valid date in YYYY-MM-DD format.'));

  const rule = validDate ? selectRule(input.asOf) : null;
  if (validDate && !rule) issues.push(issue('rule', 'unsupported-date', 'No governed EPF rule package covers this date.'));
  if (EPF_RULE_VALIDATION_ISSUES.length > 0) issues.push(issue('rule', 'invalid-rule-package', 'The bundled rule catalog failed governance validation and cannot be used safely.'));

  return { wage, age, rule, issues };
}

export function calculateEpfEstimate(input: EpfInput): EpfEstimate {
  const checked = validate(input);
  if (checked.issues.length || checked.wage === null || checked.rule === null || !Number.isInteger(checked.age)) {
    return { ok: false, issues: checked.issues };
  }

  const { wage, age, rule } = checked;
  const is60Plus = age >= 60;
  const employee = percentageOf(wage, is60Plus ? rule.employee60PlusRate : rule.employeeUnder60Rate);
  const employer = is60Plus
    ? rule.employer60PlusFixedSen
    : percentageOf(wage, wage as number <= rule.wageThresholdRinggit * 100 ? rule.employerUnder60BelowOrAtThresholdRate : rule.employerUnder60AboveThresholdRate);
  const total = addMoney(employee, employer);
  const employerRate = wage as number <= rule.wageThresholdRinggit * 100 ? rule.employerUnder60BelowOrAtThresholdRate : rule.employerUnder60AboveThresholdRate;
  const warnings: ValidationIssue[] = [
    issue('rule', 'estimate', 'Estimate only: the official KWSP Third Schedule wage table may differ from percentage arithmetic.', 'warning'),
    issue('rule', 'verify-source', `Rule package ${rule.id} was selected for ${input.asOf}; verify current official guidance before payroll use.`, 'warning'),
    ...getRuleWarnings(rule, input.asOf).map((warning) => issue('rule', warning.code, warning.message, 'warning')),
  ];
  if (!is60Plus && (wage as number) === rule.wageThresholdRinggit * 100) {
    warnings.push(issue('grossMonthlyWage', 'threshold-boundary', `RM${rule.wageThresholdRinggit.toLocaleString()} is included in the lower employer-rate band for this estimate.`, 'warning'));
  }

  const breakdown: BreakdownLine[] = [
    { id: 'wage', label: 'Gross monthly wage', formula: 'Input', amount: wage, kind: 'input' },
    { id: 'employee', label: 'Employee EPF share', formula: `Wage × ${is60Plus ? rule.employee60PlusRate : rule.employeeUnder60Rate}%`, amount: employee, kind: 'employee' },
    { id: 'employer', label: 'Employer EPF share', formula: is60Plus ? `Fixed ${rule.employer60PlusFixedSen} sen baseline assumption` : `Wage × ${employerRate}%`, amount: employer, kind: 'employer' },
    { id: 'total', label: 'Total EPF contribution', formula: 'Employee share + employer share', amount: total, kind: 'total' },
  ];
  return { ok: true, input: { grossMonthlyWage: wage, age, asOf: input.asOf }, rule, employeeContribution: employee, employerContribution: employer, totalContribution: total, breakdown, warnings };
}

export { EPF_RULES, selectRule, sen };

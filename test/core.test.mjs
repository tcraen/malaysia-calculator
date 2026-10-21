import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateEpfEstimate, divideHalfUp, EPF_RULES, EPF_RULE_VALIDATION_ISSUES, formatMoney, formatRinggit, getRuleWarnings, multiplyRate, parseMoney, parseRinggit, selectRule, sen, validateRulePackages } from '../dist/core/index.js';

test('shared money adapters agree across safe sen boundaries and rounding signs', () => {
  for (const amount of [0, 1, 5, 99, 100, 123456789, Number.MAX_SAFE_INTEGER]) {
    const formatted = formatMoney(BigInt(amount));
    assert.equal(formatRinggit(sen(amount)), formatted);
    assert.equal(parseMoney(formatted.slice(3)), BigInt(amount));
    assert.equal(parseRinggit(formatted.slice(3)), amount);
  }
  assert.equal(divideHalfUp(1n, 2n), 1n);
  assert.equal(divideHalfUp(-1n, 2n), -1n);
  assert.equal(divideHalfUp(1n, 3n), 0n);
  assert.throws(() => divideHalfUp(1n, 0n), /positive/);
});

test('governance rejects invalid rates, money parameters and rounding policy', () => {
  const rule = EPF_RULES[1];
  for (const rate of [NaN, Infinity, -1, 101, 0.00001]) {
    assert.ok(validateRulePackages([{ ...rule, employee60PlusRate: rate }]).some((issue) => issue.code === 'invalid-rate'));
  }
  assert.ok(validateRulePackages([{ ...rule, wageThresholdRinggit: 0.001 }]).some((issue) => issue.code === 'invalid-money-parameter'));
  assert.ok(validateRulePackages([{ ...rule, rounding: { method: 'floor', unit: 'sen' } }]).some((issue) => issue.code === 'unsupported-rounding'));
  assert.equal(selectRule('2025-02-31'), null);
  assert.equal(selectRule('2025-01-01', [rule, rule]), null);
});

test('applies the employer threshold at exactly RM5,000', () => {
  const result = calculateEpfEstimate({ grossMonthlyWage: '5000.00', age: '35', asOf: '2025-01-01' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.employeeContribution, 55000);
  assert.equal(result.employerContribution, 65000);
  assert.equal(result.totalContribution, 120000);
  assert.match(result.warnings.map((warning) => warning.code).join(','), /threshold-boundary/);
});

test('uses the higher-wage employer rate above the threshold', () => {
  const result = calculateEpfEstimate({ grossMonthlyWage: '5000.05', age: '35', asOf: '2025-01-01' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.employeeContribution, 55001);
  assert.equal(result.employerContribution, 60001);
  assert.equal(result.totalContribution, 115002);
});

test('uses the age-60 baseline branch and fixed employer amount', () => {
  const result = calculateEpfEstimate({ grossMonthlyWage: '1000.00', age: '60', asOf: '2025-01-01' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.employeeContribution, 5500);
  assert.equal(result.employerContribution, 500);
  assert.equal(result.totalContribution, 6000);
});

test('rounds percentage results half-up to the nearest sen', () => {
  const result = calculateEpfEstimate({ grossMonthlyWage: '0.05', age: '35', asOf: '2025-01-01' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.employeeContribution, 1);
  assert.equal(result.employerContribution, 1);
  assert.equal(formatRinggit(result.totalContribution), 'RM 0.02');
});

test('rejects malformed, zero, and out-of-range inputs', () => {
  const result = calculateEpfEstimate({ grossMonthlyWage: '12.345', age: '15', asOf: 'not-a-date' });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.issues.map((issue) => issue.code), ['invalid-money', 'invalid-age', 'invalid-date']);

  const zero = calculateEpfEstimate({ grossMonthlyWage: '0.00', age: '35', asOf: '2025-01-01' });
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.equal(zero.issues[0]?.code, 'zero-wage');

  const impossibleDate = calculateEpfEstimate({ grossMonthlyWage: '1000.00', age: '35', asOf: '2025-02-31' });
  assert.equal(impossibleDate.ok, false);
  if (!impossibleDate.ok) assert.equal(impossibleDate.issues[0]?.code, 'invalid-date');
});

test('selects historical rule packages deterministically', () => {
  assert.equal(selectRule('2024-06-30')?.id, 'epf-baseline-2024-01');
  assert.equal(selectRule('2025-01-01')?.id, 'epf-baseline-2025-01');
  assert.equal(selectRule('2023-12-31'), null);
});

test('parses only exact sen precision', () => {
  assert.equal(parseRinggit('1234.5'), 123450);
  assert.equal(parseRinggit('1234.50'), 123450);
  assert.equal(parseRinggit('1234.567'), null);
  assert.equal(parseRinggit('-1.00'), null);
});

test('parses valid grouping and rejects malformed grouping', () => {
  assert.equal(parseRinggit('1,234,567.89'), 123456789);
  assert.equal(parseRinggit('90,071,992,547,409.91'), Number.MAX_SAFE_INTEGER);
  assert.equal(parseRinggit('90,071,992,547,409.92'), null);
  assert.equal(formatRinggit(sen(Number.MAX_SAFE_INTEGER)), 'RM 90,071,992,547,409.91');
  for (const malformed of ['1,,2', '12,34', '1,23,456', ',100', '100,']) assert.equal(parseRinggit(malformed), null);
});

test('uses BigInt intermediates for legacy percentage rounding', () => {
  const amount = sen(Number.MAX_SAFE_INTEGER);
  assert.equal(multiplyRate(amount, 11), Number((BigInt(Number.MAX_SAFE_INTEGER) * 11n + 50n) / 100n));
});

test('bundled rule packages pass governance validation', () => {
  assert.deepEqual(EPF_RULE_VALIDATION_ISSUES, []);
  assert.ok(EPF_RULES.every((rule) => rule.scope.supported.length > 0 && rule.scope.excluded.length > 0));
  assert.ok(EPF_RULES.every((rule) => rule.review.status === 'provisional'));
});

test('rejects duplicate IDs and overlapping effective ranges', () => {
  const first = EPF_RULES[0];
  const second = EPF_RULES[1];
  if (!first || !second) throw new Error('Expected bundled rule packages.');
  const duplicate = { ...second, id: first.id };
  const overlap = { ...second, id: 'epf-test-overlap', effectiveFrom: '2024-06-01' };
  const issues = validateRulePackages([first, duplicate, overlap]);
  assert.ok(issues.some((issue) => issue.code === 'duplicate-id'));
  assert.ok(issues.some((issue) => issue.code === 'overlapping-effective-range'));
});

test('rejects incomplete source and review metadata', () => {
  const source = EPF_RULES[1];
  if (!source) throw new Error('Expected current bundled rule package.');
  const invalid = {
    ...source,
    id: 'epf-test-invalid-metadata',
    source: { ...source.source, title: '', url: 'not-a-url' },
    review: { ...source.review, reviewedOn: '', reviewer: '', note: '' },
  };
  const issues = validateRulePackages([invalid]);
  assert.ok(issues.some((issue) => issue.code === 'incomplete-source-metadata'));
  assert.ok(issues.some((issue) => issue.code === 'incomplete-review-metadata'));
});

test('emits future, historical, and pending-review warnings', () => {
  const historical = EPF_RULES[0];
  const current = EPF_RULES[1];
  if (!historical || !current) throw new Error('Expected bundled rule packages.');
  const historicalWarnings = getRuleWarnings(historical, '2024-06-01', '2026-10-05');
  assert.ok(historicalWarnings.some((warning) => warning.code === 'historical-rule'));
  assert.ok(historicalWarnings.some((warning) => warning.code === 'review-pending'));
  const futureWarnings = getRuleWarnings(current, '2027-01-01', '2026-10-05');
  assert.ok(futureWarnings.some((warning) => warning.code === 'future-date'));
});

test('marks stale review metadata for re-verification', () => {
  const source = EPF_RULES[1];
  if (!source) throw new Error('Expected current bundled rule package.');
  const stale = {
    ...source,
    review: { ...source.review, reviewedOn: '2024-01-01' },
    source: { ...source.source, accessedOn: '2024-01-01' },
  };
  const warnings = getRuleWarnings(stale, '2025-01-01', '2026-10-05');
  assert.ok(warnings.some((warning) => warning.code === 'stale-rule'));
});

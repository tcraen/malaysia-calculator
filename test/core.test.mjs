import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateEpfEstimate, formatRinggit, parseRinggit, selectRule } from '../dist/core/index.js';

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

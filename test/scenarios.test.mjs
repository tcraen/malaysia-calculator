import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  CALCULATOR_CATALOG,
  calculateAffordability,
  calculateAmortization,
  calculateFixedDeposit,
  calculateFlatRate,
  calculateProgressiveTax,
  calculateRefinance,
  calculateSavings,
  convertUnit,
  formatMoney,
  formatScaled,
  parseMoney,
  parsePercent,
} from '../dist/core/index.js';

const testTaxSchedule = {
  id: 'test-only-progressive-schedule',
  assessmentYear: 2000,
  residenceStatus: 'resident',
  approval: 'approved',
  sourceUrl: 'https://example.invalid/test-fixture-only',
  bands: [
    { lower: 0n, upper: 500_000n, ratePpm: 0n },
    { lower: 500_000n, upper: 2_000_000n, ratePpm: 100_000n },
    { lower: 2_000_000n, ratePpm: 200_000n },
  ],
};

function expectOk(result) {
  assert.equal(result.ok, true, result.ok ? undefined : JSON.stringify(result.issues));
  if (!result.ok) throw new Error('Expected a successful result.');
  return result.value;
}

function expectCode(result, code) {
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.issues.some((current) => current.code === code), `Expected issue ${code}`);
}

test('money and rate parsers are exact, grouped, bounded, and BigInt-safe', () => {
  assert.equal(parseMoney('1,234,567.89'), 123_456_789n);
  assert.equal(parseMoney('0'), 0n);
  assert.equal(parseMoney('12.345'), null);
  assert.equal(parseMoney('-1'), null);
  assert.equal(parseMoney('900719925474099312345.67'), 90_071_992_547_409_931_234_567n);
  assert.equal(parsePercent('4.25'), 42_500n);
  assert.equal(parsePercent('0.0001'), 1n);
  assert.equal(parsePercent('4.25001'), null);
  assert.equal(formatMoney(-123_456n), '-RM 1,234.56');
});

test('progressive tax fails closed for a non-approved schedule', () => {
  const result = calculateProgressiveTax({
    aggregateIncome: '100000', approvedDeductions: '0', approvedReliefs: '0', approvedRebates: '0', approvedAdditionalTax: '0',
    schedule: { ...testTaxSchedule, approval: 'provisional' },
  });
  expectCode(result, 'unapproved-schedule');
});

test('progressive tax handles below, at, and above every fixture threshold', () => {
  const calculate = (income) => expectOk(calculateProgressiveTax({ aggregateIncome: income, approvedDeductions: '0', approvedReliefs: '0', approvedRebates: '0', approvedAdditionalTax: '0', schedule: testTaxSchedule }));
  assert.deepEqual(calculate('4999.99'), { chargeableIncome: 499_999n, taxBeforeRebate: 0n, taxPayable: 0n });
  assert.deepEqual(calculate('5000.00'), { chargeableIncome: 500_000n, taxBeforeRebate: 0n, taxPayable: 0n });
  assert.equal(calculate('5000.01').taxPayable, 0n, 'one sen at 10% rounds half-up to zero sen');
  assert.equal(calculate('5000.05').taxPayable, 1n);
  assert.equal(calculate('20000.00').taxPayable, 150_000n);
  assert.equal(calculate('20000.01').taxPayable, 150_000n);
  assert.equal(calculate('20000.05').taxPayable, 150_001n);
});

test('progressive tax floors chargeable income and tax after rebates', () => {
  const result = expectOk(calculateProgressiveTax({ aggregateIncome: '10000', approvedDeductions: '4000', approvedReliefs: '7000', approvedRebates: '500', approvedAdditionalTax: '12.34', schedule: testTaxSchedule }));
  assert.deepEqual(result, { chargeableIncome: 0n, taxBeforeRebate: 0n, taxPayable: 1234n });
  const rebate = expectOk(calculateProgressiveTax({ aggregateIncome: '10000', approvedDeductions: '0', approvedReliefs: '0', approvedRebates: '10000', approvedAdditionalTax: '0', schedule: testTaxSchedule }));
  assert.equal(rebate.taxPayable, 0n);
});

test('zero-rate amortization handles one period and final residue', () => {
  const one = expectOk(calculateAmortization({ principal: '1000', annualRate: '0', months: 1 }));
  assert.equal(one.scheduledPayment, 100_000n);
  assert.equal(one.totalInterest, 0n);
  assert.equal(one.schedule[0].closingBalance, 0n);

  const split = expectOk(calculateAmortization({ principal: '100.00', annualRate: '0', months: 3 }));
  assert.deepEqual(split.schedule.map((row) => row.payment), [3333n, 3333n, 3334n]);
  assert.equal(split.schedule.at(-1).closingBalance, 0n);
  assert.equal(split.schedule.reduce((sum, row) => sum + row.principal, 0n), 10_000n);
});

test('interest-bearing amortization converges and reconciles at long tenure', () => {
  const result = expectOk(calculateAmortization({ principal: '350,000.00', annualRate: '4.25', months: 600 }));
  assert.equal(result.schedule.length, 600);
  assert.equal(result.schedule.at(-1).closingBalance, 0n);
  assert.equal(result.schedule.reduce((sum, row) => sum + row.principal, 0n), 35_000_000n);
  assert.equal(result.schedule.reduce((sum, row) => sum + row.interest, 0n), result.totalInterest);
  assert.equal(result.totalRepayment, 35_000_000n + result.totalInterest);
  assert.ok(result.schedule[0].interest > result.schedule.at(-1).interest);
});

test('amortization rejects zero principal, out-of-range term, and excessive rate', () => {
  expectCode(calculateAmortization({ principal: '0', annualRate: '4', months: 12 }), 'invalid-money');
  expectCode(calculateAmortization({ principal: '1000', annualRate: '4', months: 0 }), 'invalid-term');
  expectCode(calculateAmortization({ principal: '1000', annualRate: '100.0001', months: 12 }), 'invalid-rate');
});

test('flat-rate comparison matches simple flat math and differs from reducing balance', () => {
  const result = expectOk(calculateFlatRate({ principal: '50,000', annualRate: '3.5', months: 60 }));
  assert.equal(result.totalInterest, 875_000n);
  assert.equal(result.totalRepayment, 5_875_000n);
  assert.equal(result.monthlyPayment, 97_917n);
  assert.ok(result.totalInterest > result.reducingBalanceInterest);
});

test('affordability floors unavailable payment and handles zero-rate principal', () => {
  const none = expectOk(calculateAffordability({ monthlyIncome: '5000', existingCommitments: '3000', dsrLimit: '40', annualRate: '4', months: 360 }));
  assert.equal(none.currentDsrPpm, 600_000n);
  assert.equal(none.maximumDebtPayment, 200_000n);
  assert.equal(none.availablePayment, 0n);
  assert.equal(none.indicativePrincipal, 0n);

  const zeroRate = expectOk(calculateAffordability({ monthlyIncome: '5000', existingCommitments: '1000', dsrLimit: '40', annualRate: '0', months: 12 }));
  assert.equal(zeroRate.availablePayment, 100_000n);
  assert.equal(zeroRate.indicativePrincipal, 1_200_000n);
});

test('refinance reports savings, cost break-even, and no-break-even cases', () => {
  const saving = expectOk(calculateRefinance({ balance: '250000', currentRate: '5', currentMonths: 240, newRate: '3', newMonths: 240, costs: '5000' }));
  assert.ok(saving.currentPayment > saving.newPayment);
  assert.ok(saving.monthlyDifference > 0n);
  assert.ok(saving.netSavings > 0n);
  assert.ok(saving.breakEvenMonths > 0);

  const worse = expectOk(calculateRefinance({ balance: '250000', currentRate: '3', currentMonths: 240, newRate: '5', newMonths: 240, costs: '5000' }));
  assert.ok(worse.monthlyDifference < 0n);
  assert.ok(worse.netSavings < 0n);
  assert.equal(worse.breakEvenMonths, null);
});

test('savings zero-rate branch preserves exact contributions', () => {
  for (const mode of ['simple', 'compound']) {
    for (const contributionTiming of ['start', 'end']) {
      const result = expectOk(calculateSavings({ principal: '1000', monthlyContribution: '100', annualRate: '0', months: 12, mode, contributionTiming }));
      assert.deepEqual(result, { contributions: 220_000n, growth: 0n, balance: 220_000n });
    }
  }
});

test('compound savings is monotonic and start timing earns at least end timing', () => {
  const end = expectOk(calculateSavings({ principal: '1000', monthlyContribution: '100', annualRate: '6', months: 12, mode: 'compound', contributionTiming: 'end' }));
  const start = expectOk(calculateSavings({ principal: '1000', monthlyContribution: '100', annualRate: '6', months: 12, mode: 'compound', contributionTiming: 'start' }));
  const longer = expectOk(calculateSavings({ principal: '1000', monthlyContribution: '100', annualRate: '6', months: 13, mode: 'compound', contributionTiming: 'end' }));
  assert.ok(end.balance > end.contributions);
  assert.ok(start.balance > end.balance);
  assert.ok(longer.balance > end.balance);
});

test('simple savings accounts for contribution timing', () => {
  const end = expectOk(calculateSavings({ principal: '0', monthlyContribution: '100', annualRate: '12', months: 2, mode: 'simple', contributionTiming: 'end' }));
  const start = expectOk(calculateSavings({ principal: '0', monthlyContribution: '100', annualRate: '12', months: 2, mode: 'simple', contributionTiming: 'start' }));
  assert.equal(end.growth, 100n);
  assert.equal(start.growth, 300n);
});

test('fixed deposit honors day basis, zero rate, and half-up sen rounding', () => {
  const annual = expectOk(calculateFixedDeposit({ principal: '10000', annualRate: '2', tenureDays: 365, dayCountBasis: 365 }));
  assert.deepEqual(annual, { interest: 20_000n, maturityValue: 1_020_000n });
  const zero = expectOk(calculateFixedDeposit({ principal: '10000', annualRate: '0', tenureDays: 1, dayCountBasis: 366 }));
  assert.equal(zero.interest, 0n);
  expectCode(calculateFixedDeposit({ principal: '10000', annualRate: '2', tenureDays: 0, dayCountBasis: 365 }), 'invalid-term');
});

test('unit conversions cover direction, families, negatives, and round trips', () => {
  assert.equal(formatScaled(expectOk(convertUnit({ value: '1', from: 'm', to: 'cm' })).scaledValue), '100');
  assert.equal(formatScaled(expectOk(convertUnit({ value: '1', from: 'in', to: 'cm' })).scaledValue), '2.54');
  assert.equal(formatScaled(expectOk(convertUnit({ value: '0', from: 'c', to: 'f' })).scaledValue), '32');
  assert.equal(formatScaled(expectOk(convertUnit({ value: '-40', from: 'f', to: 'c' })).scaledValue), '-40');
  assert.equal(formatScaled(expectOk(convertUnit({ value: '0', from: 'c', to: 'k' })).scaledValue), '273.15');
  expectCode(convertUnit({ value: '1', from: 'kg', to: 'm' }), 'incompatible-units');

  const feet = expectOk(convertUnit({ value: '123.456', from: 'm', to: 'ft' }));
  const metres = expectOk(convertUnit({ value: formatScaled(feet.scaledValue), from: 'ft', to: 'm' }));
  assert.ok(metres.scaledValue >= 123_455_999n && metres.scaledValue <= 123_456_001n);
});

test('catalog exposes all categories and keeps unsupported statutory scopes blocked', () => {
  assert.deepEqual(new Set(CALCULATOR_CATALOG.map((item) => item.category)), new Set(['tax', 'property', 'loans', 'affordability', 'savings', 'fixed-deposit', 'conversions']));
  for (const id of ['income-tax', 'socso-eis', 'stamp-duty', 'bnm-fx', 'jkdm-fx']) {
    assert.equal(CALCULATOR_CATALOG.find((item) => item.id === id)?.status, 'blocked');
  }
  assert.equal(CALCULATOR_CATALOG.find((item) => item.id === 'epf')?.status, 'provisional');
  assert.ok(CALCULATOR_CATALOG.filter((item) => item.status === 'available').length >= 7);
});

test('built UI includes accessible tab, result, blocked-state, responsive, and print contracts', async () => {
  const [html, css, app] = await Promise.all([
    readFile(new URL('../dist/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../dist/styles.css', import.meta.url), 'utf8'),
    readFile(new URL('../dist/web/app.js', import.meta.url), 'utf8'),
  ]);
  assert.equal((html.match(/role="tab"/g) ?? []).length, 7);
  assert.equal((html.match(/role="tabpanel"/g) ?? []).length, 7);
  assert.ok((html.match(/aria-live="polite"/g) ?? []).length >= 8);
  assert.ok((html.match(/Blocked ·/g) ?? []).length >= 4);
  for (const blockedScope of ['Resident income tax', 'SOCSO, EIS &amp; net pay', 'Cash required &amp; stamp duty', 'BNM &amp; JKDM currency']) {
    assert.ok(html.includes(blockedScope), `Expected visible blocked scope: ${blockedScope}`);
  }
  assert.match(html, /Skip to calculators/);
  assert.match(css, /@media \(max-width: 500px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /@media print/);
  assert.match(app, /ArrowRight/);
  assert.match(app, /history\.replaceState/);
});

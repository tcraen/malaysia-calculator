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
  effectiveFrom: '2000-01-01',
  rounding: 'half-up-per-band-to-sen',
  approval: {
    status: 'approved',
    reviewedOn: '2026-10-05',
    reviewer: 'automated-test-fixture',
    role: 'test maintainer',
    evidence: 'Synthetic bands for engine regression tests only; not statutory data.',
  },
  source: {
    authority: 'LHDN',
    title: 'Synthetic test fixture; not a statutory schedule',
    url: 'https://www.hasil.gov.my/',
    effectiveFrom: '2000-01-01',
    accessedOn: '2026-10-05',
    locator: 'Synthetic test fixture; no statutory locator or production use.',
  },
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
  for (const malformed of ['1,,2', '12,34', '1,23,456', ',100', '100,']) assert.equal(parseMoney(malformed), null);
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
    schedule: { ...testTaxSchedule, approval: { ...testTaxSchedule.approval, status: 'provisional' } },
  });
  expectCode(result, 'unapproved-schedule');
});

test('progressive tax requires complete approval, official source metadata, and valid bands', () => {
  const calculate = (schedule) => calculateProgressiveTax({ aggregateIncome: '10000', approvedDeductions: '0', approvedReliefs: '0', approvedRebates: '0', approvedAdditionalTax: '0', schedule });
  expectCode(calculate({ ...testTaxSchedule, approval: { ...testTaxSchedule.approval, evidence: '' } }), 'incomplete-approval');
  expectCode(calculate({ ...testTaxSchedule, source: { ...testTaxSchedule.source, url: 'https://example.com/' } }), 'incomplete-source');
  expectCode(calculate({ ...testTaxSchedule, bands: [{ lower: 0n, upper: 100n, ratePpm: 0n }, { lower: 200n, ratePpm: 100_000n }] }), 'invalid-tax-bands');
  expectCode(calculate({ ...testTaxSchedule, bands: [] }), 'invalid-tax-bands');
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

test('tiny amortization preserves zero-rate residue and prevents positive-interest stalls', () => {
  const zeroRate = expectOk(calculateAmortization({ principal: '0.01', annualRate: '0', months: 600 }));
  assert.equal(zeroRate.scheduledPayment, 0n);
  assert.equal(zeroRate.schedule.length, 600);
  assert.equal(zeroRate.schedule[0].payment, 0n);
  assert.equal(zeroRate.schedule.at(-1).payment, 1n);
  assert.equal(zeroRate.schedule.at(-1).closingBalance, 0n);

  for (const principal of ['0.01', '0.06']) {
    const interestBearing = expectOk(calculateAmortization({ principal, annualRate: '100', months: 600 }));
    assert.ok(interestBearing.scheduledPayment > 0n);
    assert.ok(interestBearing.schedule.every((row) => row.principal > 0n));
    assert.equal(interestBearing.schedule.at(-1).closingBalance, 0n);
  }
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
  assert.equal(result.monthlyPayment, 97_916n);
  assert.equal(result.finalPayment, 97_956n);
  assert.equal(result.monthlyPayment * 59n + result.finalPayment, result.totalRepayment);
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

  const shorterCurrentTerm = expectOk(calculateRefinance({ balance: '100000', currentRate: '8', currentMonths: 12, newRate: '1', newMonths: 600, costs: '10000' }));
  assert.ok(shorterCurrentTerm.monthlyDifference > 0n, 'initial monthly payment falls');
  assert.ok(shorterCurrentTerm.netSavings < 0n, 'lifetime cash flows never recover costs');
  assert.equal(shorterCurrentTerm.breakEvenMonths, null);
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

test('scaled formatting rounds half-up at the requested display precision', () => {
  assert.equal(formatScaled(125_000n, 1_000_000n, 2), '0.13');
  assert.equal(formatScaled(-125_000n, 1_000_000n, 2), '-0.13');
  assert.equal(formatScaled(999_999n, 1_000_000n, 2), '1');
  assert.throws(() => formatScaled(1n, 3n, 2), /power of ten/);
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
  for (const id of ['income-tax', 'socso-eis', 'pcb', 'sst', 'stamp-duty', 'bnm-fx', 'jkdm-fx']) {
    assert.equal(CALCULATOR_CATALOG.find((item) => item.id === id)?.status, 'blocked');
  }
  assert.match(CALCULATOR_CATALOG.find((item) => item.id === 'income-tax')?.reason ?? '', /No approved, versioned LHDN/);
  assert.equal(CALCULATOR_CATALOG.find((item) => item.id === 'epf')?.status, 'provisional');
  assert.ok(CALCULATOR_CATALOG.filter((item) => item.status === 'available').length >= 7);
});

test('built UI includes accessible tab, result, blocked-state, responsive, and print contracts', async () => {
  const [html, css, app, serviceWorker] = await Promise.all([
    readFile(new URL('../dist/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../dist/styles.css', import.meta.url), 'utf8'),
    readFile(new URL('../dist/web/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../dist/sw.js', import.meta.url), 'utf8'),
  ]);
  assert.equal((html.match(/role="tab"/g) ?? []).length, 7);
  assert.equal((html.match(/role="tabpanel"/g) ?? []).length, 7);
  assert.ok((html.match(/aria-live="polite"/g) ?? []).length >= 8);
  assert.ok((html.match(/Blocked ·/g) ?? []).length >= 5);
  for (const blockedScope of ['Resident income tax', 'SOCSO, EIS &amp; PCB', 'Sales &amp; service tax (SST)', 'Cash required &amp; stamp duty', 'BNM &amp; JKDM currency']) {
    assert.ok(html.includes(blockedScope), `Expected visible blocked scope: ${blockedScope}`);
  }
  for (const officialUrl of ['hasil.gov.my/en/eduzone/tax-brochure/', 'perkeso.gov.my/?view=article', 'calcpcbplus.hasil.gov.my/', 'mysst.customs.gov.my/', 'stamps.hasil.gov.my/stamps/main/faq', 'bnm.gov.my/exchange-rates', 'webcor.customs.gov.my/cgi-bin/exchange.cgi']) {
    assert.ok(html.includes(officialUrl), `Expected direct official source link: ${officialUrl}`);
  }
  assert.equal((html.match(/class="auto-note"/g) ?? []).length, 8);
  assert.doesNotMatch(html, /class="calculate"/);
  for (const defaultValue of ['5,000.00', '350,000.00', '50,000.00', '250,000.00', '8,000.00', '10,000.00', '25,000.00']) {
    assert.match(html, new RegExp(`value="${defaultValue.replace(/[,.]/g, '\\$&')}"`));
  }
  assert.match(html, /id="tab-loans"[^>]*aria-selected="true"[^>]*tabindex="0"/);
  assert.match(html, /id="panel-loans"[^>]*data-panel="loans">/);
  assert.match(html, /id="panel-tax"[^>]*hidden/);
  assert.match(html, /Provisional rules · approval pending/);
  assert.match(html, /not an official Third Schedule determination or legal approval/);
  assert.match(html, /repository has no exact, source-dated LHDN assessment-year bands/);
  assert.match(html, /Skip to calculators/);
  assert.match(html, /id="export-button"[^>]*disabled/);
  assert.match(css, /@media \(max-width: 500px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /@media print/);
  assert.match(css, /\.auto-note/);
  assert.doesNotMatch(css, /\.blocked \{ display: none !important; \}/);
  assert.equal((html.match(/target="_blank" rel="noopener noreferrer"/g) ?? []).length, 7);
  assert.doesNotMatch(html, /target="_blank" rel="noreferrer"/);
  assert.match(app, /ArrowRight/);
  assert.match(app, /invalidHash/);
  assert.match(app, /history\.replaceState/);
  assert.match(app, /aria-atomic/);
  assert.match(app, /AUTO_CALCULATE_DELAY_MS = 300/);
  assert.match(app, /clearLatestResult\(target\);[\s\S]*target\.replaceChildren\(\);[\s\S]*updateExportAvailability\(\);[\s\S]*setTimeout\(\(\) => calculate\(false\), AUTO_CALCULATE_DELAY_MS\)/);
  assert.match(app, /addEventListener\('change', scheduleCalculation\)/);
  assert.match(app, /event\.key !== 'Enter' \|\| event\.isComposing/);
  assert.match(app, /event\.preventDefault\(\);\s*calculate\(true\)/);
  assert.match(app, /calculate\(false\)/);
  assert.match(app, /focusValidationErrors/);
  assert.match(app, /latestResultByTab\.delete\(resultTab\(target\)\)/);
  assert.match(app, /MYCALC estimate export/);
  assert.match(app, /beforeprint/);
  assert.match(serviceWorker, /const CACHE_VERSION = '[a-f0-9]{24}'/);
  assert.doesNotMatch(serviceWorker, /__BUILD_VERSION__/);
  assert.match(serviceWorker, /'\.\/core\/dates\.js'/);
  assert.match(serviceWorker, /requestUrl\.origin !== self\.location\.origin/);
  assert.match(serviceWorker, /const cache = await caches\.open\(CACHE_NAME\)/);
  assert.match(serviceWorker, /shellUrls\.has\(requestUrl\.href\)/);
  assert.doesNotMatch(serviceWorker, /cache\.put/);
  assert.match(app, /result\.warnings/);
  assert.match(app, /dataset\.provenance/);
  assert.match(app, /Offline setup failed/);
  assert.doesNotMatch(serviceWorker, /caches\.match/);
  assert.doesNotMatch(serviceWorker, /void caches\.open/);
});

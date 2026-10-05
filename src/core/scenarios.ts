export type Minor = bigint;
export type RatePpm = bigint;

export type CalculationError = { field: string; code: string; message: string };
export type CalculationResult<T> = { ok: true; value: T } | { ok: false; issues: readonly CalculationError[] };

export type TaxBand = { lower: Minor; upper?: Minor; ratePpm: RatePpm };
export type GovernedTaxSchedule = {
  id: string;
  assessmentYear: number;
  residenceStatus: 'resident';
  effectiveFrom: string;
  rounding: 'half-up-per-band-to-sen';
  approval: {
    status: 'approved' | 'provisional' | 'draft';
    reviewedOn?: string;
    reviewer?: string;
    role?: string;
    evidence?: string;
  };
  source: {
    authority: 'LHDN';
    title: string;
    url: string;
    effectiveFrom: string;
    accessedOn: string;
    locator: string;
  };
  bands: readonly TaxBand[];
};

export type AmortizationRow = {
  period: number;
  openingBalance: Minor;
  payment: Minor;
  interest: Minor;
  principal: Minor;
  closingBalance: Minor;
};

const MONEY_PATTERN = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;
const RATE_PATTERN = /^\d+(?:\.\d{1,4})?$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PPM = 1_000_000n;
const MONTHS_PER_YEAR = 12n;

function issue(field: string, code: string, message: string): CalculationError {
  return { field, code, message };
}

export function parseMoney(value: string): Minor | null {
  const trimmed = value.trim();
  if (!MONEY_PATTERN.test(trimmed)) return null;
  const normalized = trimmed.replaceAll(',', '');
  const [whole = '0', fraction = ''] = normalized.split('.');
  return BigInt(whole) * 100n + BigInt(`${fraction}00`.slice(0, 2));
}

export function parsePercent(value: string): RatePpm | null {
  const normalized = value.trim();
  if (!RATE_PATTERN.test(normalized)) return null;
  const [whole = '0', fraction = ''] = normalized.split('.');
  const hundredthsOfPpm = BigInt(whole) * 10_000n + BigInt(`${fraction}0000`.slice(0, 4));
  return hundredthsOfPpm;
}

export function formatMoney(value: Minor): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}RM ${grouped}.${fraction}`;
}

function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error('Denominator must be positive.');
  if (numerator < 0n) return -divideHalfUp(-numerator, denominator);
  return (numerator + denominator / 2n) / denominator;
}

function divideFloor(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error('Denominator must be positive.');
  return numerator / denominator;
}

function validInteger(value: number, minimum: number, maximum: number): boolean {
  return Number.isSafeInteger(value) && value >= minimum && value <= maximum;
}

function validateMoney(field: string, raw: string, allowZero = false): CalculationResult<Minor> {
  const amount = parseMoney(raw);
  if (amount === null || (!allowZero && amount === 0n)) {
    return { ok: false, issues: [issue(field, 'invalid-money', `Enter ${allowZero ? 'a non-negative amount' : 'an amount greater than zero'} with up to two decimal places.`)] };
  }
  return { ok: true, value: amount };
}

function validateRate(field: string, raw: string): CalculationResult<RatePpm> {
  const rate = parsePercent(raw);
  if (rate === null || rate > PPM) {
    return { ok: false, issues: [issue(field, 'invalid-rate', 'Enter a percentage from 0 to 100 with up to four decimal places.')] };
  }
  return { ok: true, value: rate };
}

function mergeIssues(...results: readonly CalculationResult<unknown>[]): CalculationError[] {
  return results.flatMap((result) => result.ok ? [] : result.issues);
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isNonEmpty(value: string | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateTaxSchedule(schedule: GovernedTaxSchedule): CalculationError[] {
  const approval = schedule?.approval;
  if (!approval || approval.status !== 'approved') {
    return [issue('schedule', 'unapproved-schedule', 'This income-tax schedule is not approved. Calculation is blocked.')];
  }
  if (!isNonEmpty(schedule.id) || !Number.isSafeInteger(schedule.assessmentYear) || schedule.assessmentYear < 1 || !isValidIsoDate(schedule.effectiveFrom)
    || !isValidIsoDate(approval.reviewedOn ?? '') || !isNonEmpty(approval.reviewer)
    || !isNonEmpty(approval.role) || !isNonEmpty(approval.evidence)) {
    return [issue('schedule', 'incomplete-approval', 'The approved schedule is missing identity, effective-date, or review evidence. Calculation is blocked.')];
  }
  const source = schedule.source;
  if (!source) {
    return [issue('schedule', 'incomplete-source', 'The schedule is missing consistent official source and effective-date metadata. Calculation is blocked.')];
  }
  let sourceUrlValid = false;
  try {
    const url = new URL(source.url);
    sourceUrlValid = url.protocol === 'https:' && (url.hostname === 'hasil.gov.my' || url.hostname.endsWith('.hasil.gov.my'));
  } catch {
    sourceUrlValid = false;
  }
  if (source.authority !== 'LHDN' || !isNonEmpty(source.title) || !sourceUrlValid || !isValidIsoDate(source.effectiveFrom)
    || !isValidIsoDate(source.accessedOn) || !isNonEmpty(source.locator) || source.effectiveFrom !== schedule.effectiveFrom) {
    return [issue('schedule', 'incomplete-source', 'The schedule is missing consistent official source and effective-date metadata. Calculation is blocked.')];
  }
  if (schedule.rounding !== 'half-up-per-band-to-sen' || !Array.isArray(schedule.bands) || schedule.bands.length === 0) {
    return [issue('schedule', 'invalid-tax-bands', 'The schedule must declare rounding and contain a complete progressive band table.')];
  }
  let expectedLower = 0n;
  for (const [index, band] of schedule.bands.entries()) {
    const isLast = index === schedule.bands.length - 1;
    if (typeof band?.lower !== 'bigint' || (band.upper !== undefined && typeof band.upper !== 'bigint') || typeof band?.ratePpm !== 'bigint'
      || band.lower !== expectedLower || band.lower < 0n || band.ratePpm < 0n || band.ratePpm > PPM
      || (!isLast && band.upper === undefined) || (band.upper !== undefined && band.upper <= band.lower)
      || (isLast && band.upper !== undefined)) {
      return [issue('schedule', 'invalid-tax-bands', 'Tax bands must be ordered, contiguous, non-negative, and end in one open band.')];
    }
    if (band.upper !== undefined) expectedLower = band.upper;
  }
  return [];
}

function paymentFor(principal: Minor, annualRatePpm: RatePpm, months: number): Minor {
  if (annualRatePpm === 0n) return divideHalfUp(principal, BigInt(months));
  const denominator = PPM * MONTHS_PER_YEAR;
  const base = denominator + annualRatePpm;
  const periods = BigInt(months);
  const basePower = base ** periods;
  const denominatorPower = denominator ** periods;
  const formulaPayment = divideHalfUp(principal * annualRatePpm * basePower, denominator * (basePower - denominatorPower));
  const firstInterest = divideHalfUp(principal * annualRatePpm, denominator);
  return formulaPayment > firstInterest ? formulaPayment : firstInterest + 1n;
}

function principalForPayment(payment: Minor, annualRatePpm: RatePpm, months: number): Minor {
  if (annualRatePpm === 0n) return payment * BigInt(months);
  const denominator = PPM * MONTHS_PER_YEAR;
  const base = denominator + annualRatePpm;
  const periods = BigInt(months);
  const basePower = base ** periods;
  const denominatorPower = denominator ** periods;
  return divideFloor(payment * denominator * (basePower - denominatorPower), annualRatePpm * basePower);
}

export function calculateProgressiveTax(input: {
  aggregateIncome: string;
  approvedDeductions: string;
  approvedReliefs: string;
  approvedRebates: string;
  approvedAdditionalTax: string;
  schedule: GovernedTaxSchedule;
}): CalculationResult<{ chargeableIncome: Minor; taxBeforeRebate: Minor; taxPayable: Minor }> {
  const scheduleIssues = validateTaxSchedule(input.schedule);
  if (scheduleIssues.length > 0) return { ok: false, issues: scheduleIssues };
  const incomeResult = validateMoney('aggregateIncome', input.aggregateIncome, true);
  const deductionResult = validateMoney('approvedDeductions', input.approvedDeductions, true);
  const reliefResult = validateMoney('approvedReliefs', input.approvedReliefs, true);
  const rebateResult = validateMoney('approvedRebates', input.approvedRebates, true);
  const additionalResult = validateMoney('approvedAdditionalTax', input.approvedAdditionalTax, true);
  const issues = mergeIssues(incomeResult, deductionResult, reliefResult, rebateResult, additionalResult);
  if (issues.length || !incomeResult.ok || !deductionResult.ok || !reliefResult.ok || !rebateResult.ok || !additionalResult.ok) {
    return { ok: false, issues };
  }
  const income = incomeResult.value;
  const deductions = deductionResult.value;
  const reliefs = reliefResult.value;
  const rebates = rebateResult.value;
  const additional = additionalResult.value;
  const chargeableIncome = income > deductions + reliefs ? income - deductions - reliefs : 0n;
  let taxBeforeRebate = 0n;
  for (const band of input.schedule.bands) {
    const bandEnd = band.upper === undefined || chargeableIncome < band.upper ? chargeableIncome : band.upper;
    const taxable = bandEnd > band.lower ? bandEnd - band.lower : 0n;
    taxBeforeRebate += divideHalfUp(taxable * band.ratePpm, PPM);
  }
  const afterRebate = taxBeforeRebate > rebates ? taxBeforeRebate - rebates : 0n;
  return { ok: true, value: { chargeableIncome, taxBeforeRebate, taxPayable: afterRebate + additional } };
}

export function calculateAmortization(input: { principal: string; annualRate: string; months: number }): CalculationResult<{
  scheduledPayment: Minor;
  totalInterest: Minor;
  totalRepayment: Minor;
  schedule: readonly AmortizationRow[];
}> {
  const principal = validateMoney('principal', input.principal);
  const rate = validateRate('annualRate', input.annualRate);
  const issues = mergeIssues(principal, rate);
  if (!validInteger(input.months, 1, 600)) issues.push(issue('months', 'invalid-term', 'Enter a whole-number term from 1 to 600 months.'));
  if (issues.length || !principal.ok || !rate.ok) return { ok: false, issues };
  const scheduledPayment = paymentFor(principal.value, rate.value, input.months);
  const rows: AmortizationRow[] = [];
  let balance = principal.value;
  let totalInterest = 0n;
  for (let period = 1; period <= input.months; period += 1) {
    const openingBalance = balance;
    const interest = divideHalfUp(openingBalance * rate.value, PPM * MONTHS_PER_YEAR);
    const payment = period === input.months || scheduledPayment >= openingBalance + interest ? openingBalance + interest : scheduledPayment;
    const principalPaid = payment - interest;
    balance = openingBalance - principalPaid;
    totalInterest += interest;
    rows.push({ period, openingBalance, payment, interest, principal: principalPaid, closingBalance: balance });
    if (balance === 0n) break;
  }
  return { ok: true, value: { scheduledPayment, totalInterest, totalRepayment: principal.value + totalInterest, schedule: rows } };
}

export function calculateFlatRate(input: { principal: string; annualRate: string; months: number }): CalculationResult<{
  totalInterest: Minor;
  totalRepayment: Minor;
  monthlyPayment: Minor;
  finalPayment: Minor;
  reducingBalancePayment: Minor;
  reducingBalanceInterest: Minor;
}> {
  const principal = validateMoney('principal', input.principal);
  const rate = validateRate('annualRate', input.annualRate);
  const issues = mergeIssues(principal, rate);
  if (!validInteger(input.months, 1, 600)) issues.push(issue('months', 'invalid-term', 'Enter a whole-number term from 1 to 600 months.'));
  if (issues.length || !principal.ok || !rate.ok) return { ok: false, issues };
  const totalInterest = divideHalfUp(principal.value * rate.value * BigInt(input.months), PPM * MONTHS_PER_YEAR);
  const totalRepayment = principal.value + totalInterest;
  const reducing = calculateAmortization(input);
  if (!reducing.ok) return reducing;
  const monthlyPayment = divideFloor(totalRepayment, BigInt(input.months));
  const finalPayment = totalRepayment - monthlyPayment * BigInt(input.months - 1);
  return { ok: true, value: { totalInterest, totalRepayment, monthlyPayment, finalPayment, reducingBalancePayment: reducing.value.scheduledPayment, reducingBalanceInterest: reducing.value.totalInterest } };
}

export function calculateAffordability(input: { monthlyIncome: string; existingCommitments: string; dsrLimit: string; annualRate: string; months: number }): CalculationResult<{
  currentDsrPpm: RatePpm;
  maximumDebtPayment: Minor;
  availablePayment: Minor;
  indicativePrincipal: Minor;
}> {
  const income = validateMoney('monthlyIncome', input.monthlyIncome);
  const commitments = validateMoney('existingCommitments', input.existingCommitments, true);
  const limit = validateRate('dsrLimit', input.dsrLimit);
  const rate = validateRate('annualRate', input.annualRate);
  const issues = mergeIssues(income, commitments, limit, rate);
  if (!validInteger(input.months, 1, 600)) issues.push(issue('months', 'invalid-term', 'Enter a whole-number term from 1 to 600 months.'));
  if (issues.length || !income.ok || !commitments.ok || !limit.ok || !rate.ok) return { ok: false, issues };
  const maximumDebtPayment = divideFloor(income.value * limit.value, PPM);
  const availablePayment = maximumDebtPayment > commitments.value ? maximumDebtPayment - commitments.value : 0n;
  return { ok: true, value: { currentDsrPpm: divideHalfUp(commitments.value * PPM, income.value), maximumDebtPayment, availablePayment, indicativePrincipal: principalForPayment(availablePayment, rate.value, input.months) } };
}

export function calculateRefinance(input: { balance: string; currentRate: string; currentMonths: number; newRate: string; newMonths: number; costs: string }): CalculationResult<{
  currentPayment: Minor;
  newPayment: Minor;
  monthlyDifference: Minor;
  remainingCurrentCost: Minor;
  refinancedCost: Minor;
  netSavings: Minor;
  breakEvenMonths: number | null;
}> {
  const balance = validateMoney('balance', input.balance);
  const currentRate = validateRate('currentRate', input.currentRate);
  const newRate = validateRate('newRate', input.newRate);
  const costs = validateMoney('costs', input.costs, true);
  const issues = mergeIssues(balance, currentRate, newRate, costs);
  if (!validInteger(input.currentMonths, 1, 600)) issues.push(issue('currentMonths', 'invalid-term', 'Enter 1 to 600 remaining months.'));
  if (!validInteger(input.newMonths, 1, 600)) issues.push(issue('newMonths', 'invalid-term', 'Enter 1 to 600 new-loan months.'));
  if (issues.length || !balance.ok || !currentRate.ok || !newRate.ok || !costs.ok) return { ok: false, issues };
  const current = calculateAmortization({ principal: input.balance, annualRate: input.currentRate, months: input.currentMonths });
  const replacement = calculateAmortization({ principal: input.balance, annualRate: input.newRate, months: input.newMonths });
  if (!current.ok || !replacement.ok) return { ok: false, issues: [...(!current.ok ? current.issues : []), ...(!replacement.ok ? replacement.issues : [])] };
  const monthlyDifference = current.value.scheduledPayment - replacement.value.scheduledPayment;
  const remainingCurrentCost = current.value.totalRepayment;
  const refinancedCost = replacement.value.totalRepayment + costs.value;
  const netSavings = remainingCurrentCost - refinancedCost;
  let cumulativeSavings = 0n;
  const cumulativeByMonth: bigint[] = [0n];
  const comparisonMonths = Math.max(current.value.schedule.length, replacement.value.schedule.length);
  for (let index = 0; index < comparisonMonths; index += 1) {
    cumulativeSavings += (current.value.schedule[index]?.payment ?? 0n) - (replacement.value.schedule[index]?.payment ?? 0n);
    cumulativeByMonth.push(cumulativeSavings);
  }
  let suffixMinimum = cumulativeByMonth.at(-1) ?? 0n;
  let breakEvenMonths: number | null = null;
  for (let month = cumulativeByMonth.length - 1; month >= 0; month -= 1) {
    const cumulative = cumulativeByMonth[month];
    if (cumulative === undefined) continue;
    if (cumulative < suffixMinimum) suffixMinimum = cumulative;
    if (suffixMinimum >= costs.value) breakEvenMonths = month;
  }
  return { ok: true, value: { currentPayment: current.value.scheduledPayment, newPayment: replacement.value.scheduledPayment, monthlyDifference, remainingCurrentCost, refinancedCost, netSavings, breakEvenMonths } };
}

export function calculateSavings(input: { principal: string; monthlyContribution: string; annualRate: string; months: number; contributionTiming: 'start' | 'end'; mode: 'simple' | 'compound' }): CalculationResult<{
  contributions: Minor;
  growth: Minor;
  balance: Minor;
}> {
  const principal = validateMoney('principal', input.principal, true);
  const contribution = validateMoney('monthlyContribution', input.monthlyContribution, true);
  const rate = validateRate('annualRate', input.annualRate);
  const issues = mergeIssues(principal, contribution, rate);
  if (!validInteger(input.months, 1, 1200)) issues.push(issue('months', 'invalid-term', 'Enter a whole-number term from 1 to 1,200 months.'));
  if (issues.length || !principal.ok || !contribution.ok || !rate.ok) return { ok: false, issues };
  const contributions = principal.value + contribution.value * BigInt(input.months);
  if (input.mode === 'simple') {
    const principalGrowth = divideHalfUp(principal.value * rate.value * BigInt(input.months), PPM * MONTHS_PER_YEAR);
    const contributionMonthSum = input.contributionTiming === 'start'
      ? BigInt(input.months * (input.months + 1) / 2)
      : BigInt(input.months * (input.months - 1) / 2);
    const contributionGrowth = divideHalfUp(contribution.value * rate.value * contributionMonthSum, PPM * MONTHS_PER_YEAR);
    const growth = principalGrowth + contributionGrowth;
    return { ok: true, value: { contributions, growth, balance: contributions + growth } };
  }
  let balance = principal.value;
  for (let month = 0; month < input.months; month += 1) {
    if (input.contributionTiming === 'start') balance += contribution.value;
    balance += divideHalfUp(balance * rate.value, PPM * MONTHS_PER_YEAR);
    if (input.contributionTiming === 'end') balance += contribution.value;
  }
  return { ok: true, value: { contributions, growth: balance - contributions, balance } };
}

export function calculateFixedDeposit(input: { principal: string; annualRate: string; tenureDays: number; dayCountBasis: 365 | 366 }): CalculationResult<{
  interest: Minor;
  maturityValue: Minor;
}> {
  const principal = validateMoney('principal', input.principal);
  const rate = validateRate('annualRate', input.annualRate);
  const issues = mergeIssues(principal, rate);
  if (!validInteger(input.tenureDays, 1, 3660)) issues.push(issue('tenureDays', 'invalid-term', 'Enter a tenure from 1 to 3,660 days.'));
  if (![365, 366].includes(input.dayCountBasis)) issues.push(issue('dayCountBasis', 'invalid-basis', 'Choose a 365-day or 366-day basis.'));
  if (issues.length || !principal.ok || !rate.ok) return { ok: false, issues };
  const interest = divideHalfUp(principal.value * rate.value * BigInt(input.tenureDays), PPM * BigInt(input.dayCountBasis));
  return { ok: true, value: { interest, maturityValue: principal.value + interest } };
}

export type UnitFamily = 'length' | 'mass' | 'temperature';
export type UnitCode = 'm' | 'km' | 'cm' | 'ft' | 'in' | 'kg' | 'g' | 'lb' | 'c' | 'f' | 'k';
const UNIT_SCALE = 1_000_000n;
const UNIT_FACTORS: Readonly<Record<Exclude<UnitCode, 'c' | 'f' | 'k'>, { family: Exclude<UnitFamily, 'temperature'>; toBase: bigint }>> = {
  m: { family: 'length', toBase: 1_000_000n }, km: { family: 'length', toBase: 1_000_000_000n }, cm: { family: 'length', toBase: 10_000n }, ft: { family: 'length', toBase: 304_800n }, in: { family: 'length', toBase: 25_400n },
  kg: { family: 'mass', toBase: 1_000_000n }, g: { family: 'mass', toBase: 1_000n }, lb: { family: 'mass', toBase: 453_592n },
};

function parseDecimalScaled(value: string, scale = UNIT_SCALE): bigint | null {
  const normalized = value.trim();
  if (!/^-?\d+(?:\.\d{1,6})?$/.test(normalized)) return null;
  const negative = normalized.startsWith('-');
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [whole = '0', fraction = ''] = unsigned.split('.');
  const parsed = BigInt(whole) * scale + BigInt(`${fraction}000000`.slice(0, 6));
  return negative ? -parsed : parsed;
}

export function convertUnit(input: { value: string; from: UnitCode; to: UnitCode }): CalculationResult<{ scaledValue: bigint; scale: bigint }> {
  const value = parseDecimalScaled(input.value);
  if (value === null) return { ok: false, issues: [issue('value', 'invalid-number', 'Enter a number with up to six decimal places.')] };
  const temperatures = new Set<UnitCode>(['c', 'f', 'k']);
  const fromTemperature = temperatures.has(input.from);
  const toTemperature = temperatures.has(input.to);
  if (fromTemperature !== toTemperature) return { ok: false, issues: [issue('to', 'incompatible-units', 'Choose units from the same family.')] };
  if (fromTemperature) {
    let celsius = value;
    if (input.from === 'f') celsius = divideHalfUp((value - 32n * UNIT_SCALE) * 5n, 9n);
    if (input.from === 'k') celsius = value - 273_150_000n;
    let converted = celsius;
    if (input.to === 'f') converted = divideHalfUp(celsius * 9n, 5n) + 32n * UNIT_SCALE;
    if (input.to === 'k') converted = celsius + 273_150_000n;
    return { ok: true, value: { scaledValue: converted, scale: UNIT_SCALE } };
  }
  const from = UNIT_FACTORS[input.from as keyof typeof UNIT_FACTORS];
  const to = UNIT_FACTORS[input.to as keyof typeof UNIT_FACTORS];
  if (!from || !to || from.family !== to.family) return { ok: false, issues: [issue('to', 'incompatible-units', 'Choose units from the same family.')] };
  return { ok: true, value: { scaledValue: divideHalfUp(value * from.toBase, to.toBase), scale: UNIT_SCALE } };
}

export function formatScaled(value: bigint, scale = UNIT_SCALE, maximumDecimals = 6): string {
  const scaleText = scale.toString();
  if (!/^10*$/.test(scaleText) || !Number.isSafeInteger(maximumDecimals) || maximumDecimals < 0) throw new Error('Scale must be a positive power of ten and decimal precision must be a non-negative integer.');
  const fractionWidth = scaleText.length - 1;
  const removedDecimals = Math.max(0, fractionWidth - maximumDecimals);
  const divisor = 10n ** BigInt(removedDecimals);
  const rounded = divideHalfUp(value, divisor);
  const displayScale = scale / divisor;
  const negative = rounded < 0n;
  const absolute = negative ? -rounded : rounded;
  const whole = absolute / displayScale;
  const displayWidth = fractionWidth - removedDecimals;
  const fraction = displayWidth === 0 ? '' : (absolute % displayScale).toString().padStart(displayWidth, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

export const CALCULATOR_CATALOG = [
  { id: 'income-tax', category: 'tax', title: 'Resident income tax', status: 'blocked', reason: 'No approved, versioned LHDN assessment-year band schedule is bundled.' },
  { id: 'epf', category: 'tax', title: 'EPF planning estimate', status: 'provisional', reason: 'Existing percentage baseline only; official Third Schedule lookup remains unapproved.' },
  { id: 'socso-eis', category: 'tax', title: 'SOCSO & EIS', status: 'blocked', reason: 'Approved, effective-dated PERKESO Act 4 and Act 800 contribution schedule packages are not bundled.' },
  { id: 'pcb', category: 'tax', title: 'PCB / MTD', status: 'blocked', reason: 'No approved LHDN computerized calculation specification package is bundled.' },
  { id: 'sst', category: 'tax', title: 'Sales & service tax (SST)', status: 'blocked', reason: 'No approved effective-dated JKDM classification, rate, and exemption package is bundled.' },
  { id: 'stamp-duty', category: 'property', title: 'Property stamp duty', status: 'blocked', reason: 'Effective-dated statutory instrument tables and legal review are not approved.' },
  { id: 'loan', category: 'loans', title: 'Reducing-balance loan', status: 'available', reason: 'Generic user-input scenario.' },
  { id: 'flat-rate', category: 'loans', title: 'Flat-rate comparison', status: 'available', reason: 'Generic user-input scenario.' },
  { id: 'refinance', category: 'loans', title: 'Refinance comparison', status: 'available', reason: 'Generic user-input scenario; excludes fees not entered by the user.' },
  { id: 'affordability', category: 'affordability', title: 'DSR & affordability', status: 'available', reason: 'User-selected threshold; not a lender approval prediction.' },
  { id: 'savings', category: 'savings', title: 'Savings growth', status: 'available', reason: 'Generic user-input scenario.' },
  { id: 'fixed-deposit', category: 'fixed-deposit', title: 'Fixed deposit', status: 'available', reason: 'User-entered rate and day-count convention; no bank product terms.' },
  { id: 'units', category: 'conversions', title: 'Unit conversions', status: 'available', reason: 'Fixed mathematical conversion factors.' },
  { id: 'bnm-fx', category: 'conversions', title: 'BNM reference conversion', status: 'blocked', reason: 'No approved dated BNM rate package is bundled.' },
  { id: 'jkdm-fx', category: 'conversions', title: 'JKDM customs conversion', status: 'blocked', reason: 'No approved effective-week JKDM rate package is bundled.' },
] as const;

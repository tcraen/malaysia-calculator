import {
  calculateAffordability,
  calculateAmortization,
  calculateEpfEstimate,
  calculateFixedDeposit,
  calculateFlatRate,
  calculateRefinance,
  calculateSavings,
  convertUnit,
  formatMoney,
  formatRinggit,
  formatScaled,
} from '../core/index.js';
import type { CalculationError, UnitCode } from '../core/index.js';

type TabId = 'tax' | 'property' | 'loans' | 'affordability' | 'savings' | 'fixed-deposit' | 'conversions';
const tabIds: readonly TabId[] = ['tax', 'property', 'loans', 'affordability', 'savings', 'fixed-deposit', 'conversions'];
const tabs = tabIds.map((id) => required<HTMLButtonElement>(`#tab-${id}`));
const panels = new Map(tabIds.map((id) => [id, required<HTMLElement>(`#panel-${id}`)]));
const exportButton = required<HTMLButtonElement>('#export-button');
const latestResultByTab = new Map<TabId, HTMLElement>();
const offlineStatus = required<HTMLElement>('#offline-status');
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => { offlineStatus.textContent = 'Offline app shell is ready. Rule approval and source dates still apply.'; })
    .catch(() => { offlineStatus.textContent = 'Offline setup failed. Keep this tab open or reconnect before reopening.'; });
} else {
  offlineStatus.textContent = 'Offline installation is unavailable in this browser.';
}

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required element: ${selector}`);
  return element;
}

function activePanel(): HTMLElement {
  return panels.get(tabFromHash()) ?? required<HTMLElement>('#panel-loans');
}

function updateExportAvailability(): void {
  const result = latestResultByTab.get(tabFromHash());
  exportButton.disabled = !result?.classList.contains('visible') || result.classList.contains('result-error');
}

function activateTab(id: TabId, options: { focus?: boolean; history?: boolean } = {}): void {
  for (const tab of tabs) {
    const selected = tab.dataset.tab === id;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const [panelId, panel] of panels) panel.hidden = panelId !== id;
  if (options.focus) required<HTMLButtonElement>(`#tab-${id}`).focus();
  const hashTab = window.location.hash.slice(1);
  const invalidHash = !tabIds.includes(hashTab as TabId);
  if (window.location.hash !== `#${id}` && (options.history !== false || invalidHash)) {
    history.replaceState(null, '', `#${id}`);
  }
  updateExportAvailability();
}

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener('click', () => activateTab(tab.dataset.tab as TabId));
  tab.addEventListener('keydown', (event) => {
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    const nextId = tabIds[next];
    if (nextId) activateTab(nextId, { focus: true });
  });
}

function tabFromHash(): TabId {
  const candidate = window.location.hash.slice(1);
  return tabIds.includes(candidate as TabId) ? candidate as TabId : 'loans';
}
activateTab(tabFromHash(), { history: false });
window.addEventListener('hashchange', () => activateTab(tabFromHash(), { history: false }));

let deferredInstall: BeforeInstallPromptEvent | null = null;
const installButton = required<HTMLButtonElement>('#install-button');
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstall = event as BeforeInstallPromptEvent;
  installButton.hidden = false;
});
installButton.addEventListener('click', async () => {
  if (!deferredInstall) return;
  await deferredInstall.prompt();
  deferredInstall = null;
  installButton.hidden = true;
});
required<HTMLButtonElement>('#print-button').addEventListener('click', () => window.print());

exportButton.addEventListener('click', () => {
  const result = latestResultByTab.get(tabFromHash());
  if (!result?.classList.contains('visible') || result.classList.contains('result-error')) return;
  const calculator = result.closest('.calculator')?.querySelector('h3')?.textContent?.trim() ?? 'Calculator result';
  const lines = [
    'MYCALC estimate export',
    `Calculator: ${calculator}`,
    `Generated: ${new Date().toISOString()}`,
    '',
    ...Array.from(result.querySelectorAll<HTMLElement>('.metric')).map((row) => {
      const label = row.querySelector('span')?.textContent?.trim() ?? '';
      const value = row.querySelector('strong')?.textContent?.trim() ?? '';
      return `${label}: ${value}`;
    }),
    '',
    result.querySelector('.result-note')?.textContent?.trim() ?? '',
    result.querySelector('[data-provenance]')?.textContent?.trim() ?? '',
    '',
    'Estimate only. Verify applicable rules, rates, assumptions, and product disclosures.',
  ];
  const table = result.querySelector('table');
  if (table) {
    lines.push('', ...Array.from(table.rows).map((row) => Array.from(row.cells).map((cell) => cell.textContent?.trim() ?? '').join('\t')));
  }
  const url = URL.createObjectURL(new Blob([`${lines.join('\n')}\n`], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `mycalc-${tabFromHash()}-estimate.txt`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
});

let printDetailStates: readonly [HTMLDetailsElement, boolean][] = [];
window.addEventListener('beforeprint', () => {
  printDetailStates = Array.from(activePanel().querySelectorAll<HTMLDetailsElement>('details')).map((details) => [details, details.open]);
  for (const [details] of printDetailStates) details.open = true;
});
window.addEventListener('afterprint', () => {
  for (const [details, wasOpen] of printDetailStates) details.open = wasOpen;
  printDetailStates = [];
});

for (const result of document.querySelectorAll<HTMLElement>('.result[aria-live]')) result.setAttribute('aria-atomic', 'true');

function text(form: HTMLFormElement, name: string): string {
  return String(new FormData(form).get(name) ?? '');
}
function integer(form: HTMLFormElement, name: string): number {
  return Number(text(form, name));
}
function clearValidation(form: HTMLFormElement): void {
  for (const field of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[aria-invalid="true"]')) {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-errormessage');
  }
}
function resultTab(target: HTMLElement): TabId {
  const id = target.closest<HTMLElement>('[data-panel]')?.dataset.panel;
  if (!tabIds.includes(id as TabId)) throw new Error('Result is outside a calculator tab panel.');
  return id as TabId;
}

function clearLatestResult(target: HTMLElement): void {
  latestResultByTab.delete(resultTab(target));
}

let focusValidationErrors = false;

function renderErrors(form: HTMLFormElement, target: HTMLElement, issues: readonly CalculationError[]): void {
  clearValidation(form);
  clearLatestResult(target);
  const heading = document.createElement('strong');
  heading.textContent = 'Check these inputs';
  const list = document.createElement('ul');
  for (const [index, current] of issues.entries()) {
    const field = form.elements.namedItem(current.field);
    const item = document.createElement('li');
    item.id = `${form.id}-${current.field}-error-${index}`;
    item.textContent = current.message;
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-errormessage', item.id);
    }
    list.append(item);
  }
  target.className = 'result result-error visible';
  target.replaceChildren(heading, list);
  updateExportAvailability();
  if (focusValidationErrors) {
    const firstInvalid = form.querySelector<HTMLElement>('[aria-invalid="true"]');
    firstInvalid?.focus();
  }
}
function metric(label: string, value: string, featured = false): HTMLElement {
  const row = document.createElement('div');
  row.className = featured ? 'metric featured' : 'metric';
  const name = document.createElement('span');
  name.textContent = label;
  const amount = document.createElement('strong');
  amount.textContent = value;
  row.append(name, amount);
  return row;
}
function renderMetrics(form: HTMLFormElement, target: HTMLElement, rows: readonly [string, string, boolean?][], note: string): void {
  clearValidation(form);
  const grid = document.createElement('div');
  grid.className = 'metrics';
  for (const [label, value, featured] of rows) grid.append(metric(label, value, featured));
  const explanation = document.createElement('p');
  explanation.className = 'result-note';
  explanation.textContent = note;
  target.className = 'result visible';
  target.replaceChildren(grid, explanation);
  latestResultByTab.set(resultTab(target), target);
  updateExportAvailability();
}
const AUTO_CALCULATE_DELAY_MS = 300;

function bind(formId: string, targetId: string, handler: (form: HTMLFormElement, target: HTMLElement) => void): void {
  const form = required<HTMLFormElement>(`#${formId}`);
  const target = required<HTMLElement>(`#${targetId}`);
  let timer: number | undefined;

  const calculate = (focusErrors: boolean): void => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
    focusValidationErrors = focusErrors;
    try {
      handler(form, target);
    } finally {
      focusValidationErrors = false;
      target.removeAttribute('aria-busy');
    }
  };

  const scheduleCalculation = (): void => {
    clearValidation(form);
    clearLatestResult(target);
    target.className = 'result';
    target.replaceChildren();
    target.setAttribute('aria-busy', 'true');
    updateExportAvailability();
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => calculate(false), AUTO_CALCULATE_DELAY_MS);
  };

  form.addEventListener('input', scheduleCalculation);
  form.addEventListener('change', scheduleCalculation);
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    calculate(true);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    calculate(true);
  });
  calculate(false);
}

bind('epf-form', 'epf-result', (form, target) => {
  const result = calculateEpfEstimate({ grossMonthlyWage: text(form, 'grossMonthlyWage'), age: text(form, 'age'), asOf: text(form, 'asOf') });
  if (!result.ok) return renderErrors(form, target, result.issues.map((item) => ({ field: item.field, code: item.code, message: item.message })));
  renderMetrics(form, target, [
    ['Employee share', formatRinggit(result.employeeContribution)],
    ['Employer share', formatRinggit(result.employerContribution)],
    ['Estimated total', formatRinggit(result.totalContribution), true],
  ], `${result.rule.id} · ${result.rule.review.status} · Official Third Schedule table lookup is not implemented.`);
  const provenance = document.createElement('div');
  provenance.dataset.provenance = '';
  const warnings = document.createElement('ul');
  warnings.setAttribute('aria-label', 'Rule warnings');
  for (const warning of result.warnings) {
    const item = document.createElement('li');
    item.textContent = warning.message;
    warnings.append(item);
  }
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Inputs, formula, assumptions and rule source';
  const lines = [
    `Inputs: wage ${formatRinggit(result.input.grossMonthlyWage)}; age ${result.input.age}; rules as of ${result.input.asOf}.`,
    `Rule: ${result.rule.id}; effective ${result.rule.effectiveFrom} to ${result.rule.effectiveTo ?? 'open-ended (provisional)'}.`,
    `Source accessed: ${result.rule.source.accessedOn}; review: ${result.rule.review.reviewedOn}, ${result.rule.review.reviewer}, ${result.rule.review.status}.`,
    `Rounding: ${result.rule.rounding.method}.`,
    ...result.breakdown.map((line) => `${line.label}: ${line.formula} = ${formatRinggit(line.amount)}.`),
    ...result.rule.assumptions,
    ...result.rule.scope.excluded.map((excluded) => `Excluded: ${excluded}`),
  ];
  details.append(summary);
  for (const line of lines) {
    const paragraph = document.createElement('p');
    paragraph.textContent = `${line}\n`;
    details.append(paragraph);
  }
  const source = document.createElement('a');
  source.href = result.rule.source.url;
  source.textContent = `${result.rule.source.title}: ${result.rule.source.url}`;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  details.append(source);
  provenance.append(warnings, details);
  target.append(provenance);
});

bind('loan-form', 'loan-result', (form, target) => {
  const result = calculateAmortization({ principal: text(form, 'principal'), annualRate: text(form, 'annualRate'), months: integer(form, 'months') });
  if (!result.ok) return renderErrors(form, target, result.issues);
  renderMetrics(form, target, [
    ['Scheduled monthly payment', formatMoney(result.value.scheduledPayment), true],
    ['Total interest', formatMoney(result.value.totalInterest)],
    ['Total repayment', formatMoney(result.value.totalRepayment)],
    ['Final payment', formatMoney(result.value.schedule.at(-1)?.payment ?? 0n)],
  ], 'Monthly-rest reducing-balance illustration. The final payment absorbs sen-rounding residue.');
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = `View ${result.value.schedule.length}-month amortization schedule`;
  const scroll = document.createElement('div');
  scroll.className = 'table-scroll';
  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>Month</th><th>Opening</th><th>Payment</th><th>Interest</th><th>Principal</th><th>Closing</th></tr></thead>';
  const body = document.createElement('tbody');
  for (const row of result.value.schedule) {
    const tr = document.createElement('tr');
    for (const value of [String(row.period), formatMoney(row.openingBalance), formatMoney(row.payment), formatMoney(row.interest), formatMoney(row.principal), formatMoney(row.closingBalance)]) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    }
    body.append(tr);
  }
  table.append(body);
  scroll.append(table);
  details.append(summary, scroll);
  target.append(details);
});

bind('flat-form', 'flat-result', (form, target) => {
  const result = calculateFlatRate({ principal: text(form, 'principal'), annualRate: text(form, 'annualRate'), months: integer(form, 'months') });
  if (!result.ok) return renderErrors(form, target, result.issues);
  renderMetrics(form, target, [
    ['Regular flat payment', formatMoney(result.value.monthlyPayment), true],
    ['Final flat payment', formatMoney(result.value.finalPayment)],
    ['Flat total interest', formatMoney(result.value.totalInterest)],
    ['Reducing-balance payment', formatMoney(result.value.reducingBalancePayment)],
    ['Reducing-balance interest', formatMoney(result.value.reducingBalanceInterest)],
  ], 'Same entered nominal rate and term; fees and product-specific effective-rate disclosures are excluded.');
});

bind('refinance-form', 'refinance-result', (form, target) => {
  const result = calculateRefinance({ balance: text(form, 'balance'), currentRate: text(form, 'currentRate'), currentMonths: integer(form, 'currentMonths'), newRate: text(form, 'newRate'), newMonths: integer(form, 'newMonths'), costs: text(form, 'costs') });
  if (!result.ok) return renderErrors(form, target, result.issues);
  renderMetrics(form, target, [
    ['Current monthly payment', formatMoney(result.value.currentPayment)],
    ['New monthly payment', formatMoney(result.value.newPayment), true],
    ['Monthly difference', formatMoney(result.value.monthlyDifference)],
    ['Net lifetime savings', formatMoney(result.value.netSavings)],
    ['Cost break-even', result.value.breakEvenMonths === null ? 'Not reached' : `${result.value.breakEvenMonths} months`],
  ], 'Compares entered cash flows only. Lock-ins, legal fees, valuation, insurance, rebates, and settlement terms are excluded unless included in costs.');
});

bind('affordability-form', 'affordability-result', (form, target) => {
  const result = calculateAffordability({ monthlyIncome: text(form, 'monthlyIncome'), existingCommitments: text(form, 'existingCommitments'), dsrLimit: text(form, 'dsrLimit'), annualRate: text(form, 'annualRate'), months: integer(form, 'months') });
  if (!result.ok) return renderErrors(form, target, result.issues);
  renderMetrics(form, target, [
    ['Current DSR', `${formatScaled(result.value.currentDsrPpm, 10_000n, 2)}%`],
    ['Maximum debt payments', formatMoney(result.value.maximumDebtPayment)],
    ['Available new payment', formatMoney(result.value.availablePayment), true],
    ['Indicative principal', formatMoney(result.value.indicativePrincipal)],
  ], 'A user-defined planning scenario, not a universal lender threshold, credit assessment, or approval prediction.');
});

bind('savings-form', 'savings-result', (form, target) => {
  const timing = text(form, 'contributionTiming') === 'start' ? 'start' : 'end';
  const mode = text(form, 'mode') === 'simple' ? 'simple' : 'compound';
  const result = calculateSavings({ principal: text(form, 'principal'), monthlyContribution: text(form, 'monthlyContribution'), annualRate: text(form, 'annualRate'), months: integer(form, 'months'), contributionTiming: timing, mode });
  if (!result.ok) return renderErrors(form, target, result.issues);
  renderMetrics(form, target, [
    ['Your contributions', formatMoney(result.value.contributions)],
    ['Estimated growth', formatMoney(result.value.growth)],
    ['Projected balance', formatMoney(result.value.balance), true],
  ], `${mode === 'compound' ? 'Monthly compounding' : 'Simple interest'} with contributions at the ${timing} of each month. Nominal rate; no guarantee.`);
});

bind('fd-form', 'fd-result', (form, target) => {
  const basis = integer(form, 'dayCountBasis') === 366 ? 366 : 365;
  const result = calculateFixedDeposit({ principal: text(form, 'principal'), annualRate: text(form, 'annualRate'), tenureDays: integer(form, 'tenureDays'), dayCountBasis: basis });
  if (!result.ok) return renderErrors(form, target, result.issues);
  renderMetrics(form, target, [
    ['Estimated interest', formatMoney(result.value.interest)],
    ['Maturity value', formatMoney(result.value.maturityValue), true],
  ], `Simple interest using entered days ÷ ${basis}. Verify the bank's current disclosure, payout convention, and product terms.`);
});

const unitLabels: Readonly<Record<UnitCode, string>> = { m: 'm', km: 'km', cm: 'cm', ft: 'ft', in: 'in', kg: 'kg', g: 'g', lb: 'lb', c: '°C', f: '°F', k: 'K' };
bind('units-form', 'units-result', (form, target) => {
  const from = text(form, 'from') as UnitCode;
  const to = text(form, 'to') as UnitCode;
  const result = convertUnit({ value: text(form, 'value'), from, to });
  if (!result.ok) return renderErrors(form, target, result.issues);
  renderMetrics(form, target, [['Converted value', `${formatScaled(result.value.scaledValue)} ${unitLabels[to]}`, true]], `${text(form, 'value')} ${unitLabels[from]} converted with a fixed mathematical factor.`);
});

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };

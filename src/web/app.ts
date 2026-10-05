import { calculateEpfEstimate, formatRinggit } from '../core/index.js';
import type { EpfEstimate, ValidationIssue } from '../core/index.js';

const form = document.querySelector<HTMLFormElement>('#calculator-form');
const result = document.querySelector<HTMLElement>('#result');
const emptyState = document.querySelector<HTMLElement>('#empty-state');
const ruleMeta = document.querySelector<HTMLElement>('#rule-meta');
const installButton = document.querySelector<HTMLButtonElement>('#install-button');
const printButton = document.querySelector<HTMLButtonElement>('#print-button');
const exportButton = document.querySelector<HTMLButtonElement>('#export-button');

if (!form || !result || !emptyState || !ruleMeta || !installButton || !printButton || !exportButton) throw new Error('Calculator shell is missing required elements.');
const calculatorForm = form;
const resultPanel = result;
const emptyPanel = emptyState;
const ruleMetaLabel = ruleMeta;
const installCta = installButton;
const printCta = printButton;
const exportCta = exportButton;
const fields = ['grossMonthlyWage', 'age', 'asOf'] as const;
type InputField = (typeof fields)[number];
const inputs = new Map<InputField, HTMLInputElement>();
for (const field of fields) {
  const input = calculatorForm.elements.namedItem(field);
  if (!(input instanceof HTMLInputElement)) throw new Error(`Missing input: ${field}`);
  inputs.set(field, input);
  input.addEventListener('input', () => clearFieldError(field));
}

let latestEstimate: Extract<EpfEstimate, { ok: true }> | null = null;
let deferredInstall: BeforeInstallPromptEvent | null = null;
calculatorForm.noValidate = true;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstall = event as BeforeInstallPromptEvent;
  installCta.hidden = false;
});
installCta.addEventListener('click', async () => {
  if (!deferredInstall) return;
  await deferredInstall.prompt();
  deferredInstall = null;
  installCta.hidden = true;
});
printCta.addEventListener('click', () => window.print());
exportCta.addEventListener('click', () => {
  if (!latestEstimate) return;
  const content = buildExportSummary(latestEstimate);
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `my-calc-epf-estimate-${latestEstimate.input.asOf}.txt`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
});

calculatorForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const formData = new FormData(calculatorForm);
  const estimate = calculateEpfEstimate({
    grossMonthlyWage: String(formData.get('grossMonthlyWage') ?? ''),
    age: String(formData.get('age') ?? ''),
    asOf: String(formData.get('asOf') ?? ''),
  });
  render(estimate);
});

function createElement<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
}

function list(items: readonly string[]): HTMLUListElement {
  const element = createElement('ul');
  for (const item of items) element.append(createElement('li', item));
  return element;
}

function clearFieldError(field: InputField): void {
  const input = inputs.get(field);
  const message = document.querySelector<HTMLElement>(`#${field}-error`);
  if (!input || !message) return;
  input.removeAttribute('aria-invalid');
  message.hidden = true;
  message.textContent = '';
}

function showFieldError(field: InputField, messageText: string): void {
  const input = inputs.get(field);
  const message = document.querySelector<HTMLElement>(`#${field}-error`);
  if (!input || !message) return;
  input.setAttribute('aria-invalid', 'true');
  message.hidden = false;
  message.textContent = messageText;
}

function resetFieldErrors(): void {
  for (const field of fields) clearFieldError(field);
}

function renderIssues(issues: readonly ValidationIssue[]): void {
  const panel = createElement('div');
  panel.className = 'error-panel';
  panel.setAttribute('role', 'alert');
  panel.append(createElement('h2', 'Check your inputs'));
  const fieldIssues = new Set<string>();
  for (const current of issues) {
    if (current.severity !== 'error' || !fields.includes(current.field as InputField)) continue;
    if (fieldIssues.has(current.field)) continue;
    fieldIssues.add(current.field);
    showFieldError(current.field as InputField, current.message);
  }
  const summary = createElement('ul');
  for (const current of issues) {
    const item = createElement('li');
    item.append(createElement('strong', `${current.field}: `), document.createTextNode(current.message));
    summary.append(item);
  }
  panel.append(summary);
  resultPanel.replaceChildren(panel);
}

function renderWarnings(estimate: Extract<EpfEstimate, { ok: true }>): HTMLElement {
  const panel = createElement('div');
  panel.className = 'warnings';
  panel.append(createElement('h3', 'Warnings & assumptions'));
  panel.append(list(estimate.warnings.map((warning) => warning.message)));
  const scope = createElement('div');
  scope.className = 'scope-summary';
  scope.append(createElement('h3', 'Supported scope and member assumptions'));
  scope.append(createElement('h4', 'Supported'));
  scope.append(list(estimate.rule.scope.supported));
  scope.append(createElement('h4', 'Assumptions'));
  scope.append(list(estimate.rule.assumptions));
  scope.append(createElement('h4', 'Not supported'));
  scope.append(list(estimate.rule.scope.excluded));
  panel.append(scope);
  return panel;
}

function render(estimate: EpfEstimate): void {
  emptyPanel.hidden = true;
  resultPanel.hidden = false;
  resetFieldErrors();
  latestEstimate = null;
  printCta.hidden = true;
  exportCta.hidden = true;
  if (!estimate.ok) {
    ruleMetaLabel.textContent = 'Input needs attention';
    renderIssues(estimate.issues);
    return;
  }

  latestEstimate = estimate;
  printCta.hidden = false;
  exportCta.hidden = false;
  ruleMetaLabel.textContent = `${estimate.rule.id} · effective ${estimate.rule.effectiveFrom}`;
  const content = document.createDocumentFragment();
  const hero = createElement('div');
  hero.className = 'result-hero';
  hero.append(createElement('span', 'Estimated monthly total'), createElement('strong', formatRinggit(estimate.totalContribution)), createElement('span', 'Employee + employer contributions'));
  content.append(hero);

  const breakdown = createElement('div');
  breakdown.className = 'breakdown';
  for (const line of estimate.breakdown) {
    const row = createElement('div');
    row.className = `breakdown-row ${line.kind}`;
    const description = createElement('div');
    description.append(createElement('strong', line.label), createElement('small', line.formula));
    row.append(description, createElement('strong', formatRinggit(line.amount)));
    breakdown.append(row);
  }
  content.append(breakdown, renderWarnings(estimate));
  const source = createElement('p');
  source.className = 'source-note';
  source.append(document.createTextNode('Source: '));
  const sourceLink = createElement('a', estimate.rule.source.title);
  sourceLink.href = estimate.rule.source.url;
  sourceLink.target = '_blank';
  sourceLink.rel = 'noreferrer';
  source.append(sourceLink, document.createTextNode(` · accessed ${estimate.rule.source.accessedOn} · review ${estimate.rule.review.status}`));
  content.append(source);
  resultPanel.replaceChildren(content);
}

function buildExportSummary(estimate: Extract<EpfEstimate, { ok: true }>): string {
  const lines = [
    'Malaysia Calculator — EPF planning estimate',
    `Effective date: ${estimate.input.asOf}`,
    `Gross monthly wage: ${formatRinggit(estimate.input.grossMonthlyWage)}`,
    `Member age: ${estimate.input.age}`,
    `Rule package: ${estimate.rule.id}`,
    `Rule effective from: ${estimate.rule.effectiveFrom}`,
    `Rule review status: ${estimate.rule.review.status}`,
    '',
    'Breakdown:',
    ...estimate.breakdown.map((line) => `- ${line.label}: ${formatRinggit(line.amount)} (${line.formula})`),
    '',
    'Warnings:',
    ...estimate.warnings.map((warning) => `- ${warning.message}`),
    '',
    'Supported scope:',
    ...estimate.rule.scope.supported.map((item) => `- ${item}`),
    '',
    'Member assumptions:',
    ...estimate.rule.assumptions.map((item) => `- ${item}`),
    '',
    'Excluded scope:',
    ...estimate.rule.scope.excluded.map((item) => `- ${item}`),
    '',
    `Source: ${estimate.rule.source.title} (${estimate.rule.source.url}), accessed ${estimate.rule.source.accessedOn}`,
    'This is an estimate, not an official KWSP determination.',
  ];
  return `${lines.join('\n')}\n`;
}

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };

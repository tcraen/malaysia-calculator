import { calculateEpfEstimate, formatRinggit } from '../core/index.js';
import type { EpfEstimate } from '../core/index.js';

const form = document.querySelector<HTMLFormElement>('#calculator-form');
const result = document.querySelector<HTMLElement>('#result');
const emptyState = document.querySelector<HTMLElement>('#empty-state');
const ruleMeta = document.querySelector<HTMLElement>('#rule-meta');
const installButton = document.querySelector<HTMLButtonElement>('#install-button');

if (!form || !result || !emptyState || !ruleMeta || !installButton) throw new Error('Calculator shell is missing required elements.');
const calculatorForm = form;
const resultPanel = result;
const emptyPanel = emptyState;
const ruleMetaLabel = ruleMeta;
const installCta = installButton;

let deferredInstall: BeforeInstallPromptEvent | null = null;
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

function render(estimate: EpfEstimate): void {
  emptyPanel.hidden = true;
  resultPanel.hidden = false;
  if (!estimate.ok) {
    ruleMetaLabel.textContent = 'Input needs attention';
    resultPanel.innerHTML = `<div class="error-panel"><h2>Check your inputs</h2><ul>${estimate.issues.map((current) => `<li><strong>${current.field}:</strong> ${current.message}</li>`).join('')}</ul></div>`;
    return;
  }
  ruleMetaLabel.textContent = `${estimate.rule.id} · effective ${estimate.rule.effectiveFrom}`;
  resultPanel.innerHTML = `
    <div class="result-hero"><span class="eyebrow">Estimated monthly total</span><strong>${formatRinggit(estimate.totalContribution)}</strong><span>Employee + employer contributions</span></div>
    <div class="breakdown">${estimate.breakdown.map((line) => `<div class="breakdown-row ${line.kind}"><div><strong>${line.label}</strong><small>${line.formula}</small></div><strong>${formatRinggit(line.amount)}</strong></div>`).join('')}</div>
    <div class="warnings"><h3>Warnings & assumptions</h3><ul>${estimate.warnings.map((warning) => `<li>${warning.message}</li>`).join('')}</ul></div>
  `;
}

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };

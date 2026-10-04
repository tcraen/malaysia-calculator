import type { Sen } from './types.js';

export function sen(value: number): Sen {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Money must be a non-negative integer number of sen.');
  }
  return value as Sen;
}

export function parseRinggit(value: string): Sen | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [ringgit, fraction = ''] = trimmed.split('.');
  const fractionInSen = `${fraction}00`.slice(0, 2);
  const amount = Number(ringgit) * 100 + Number(fractionInSen);
  return Number.isSafeInteger(amount) ? sen(amount) : null;
}

export function multiplyRate(amount: Sen, numerator: number, denominator = 100): Sen {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) {
    throw new Error('Rate must use safe integer factors.');
  }
  const product = (amount as number) * numerator;
  return sen(Math.floor((product + denominator / 2) / denominator));
}

export function addMoney(...amounts: Sen[]): Sen {
  return sen(amounts.reduce((sum, amount) => sum + amount, 0));
}

export function formatRinggit(amount: Sen): string {
  return `RM ${(amount as number / 100).toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

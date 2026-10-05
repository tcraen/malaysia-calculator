import type { Sen } from './types.js';

export function sen(value: number): Sen {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Money must be a non-negative integer number of sen.');
  }
  return value as Sen;
}

export function parseRinggit(value: string): Sen | null {
  const trimmed = value.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const normalized = trimmed.replaceAll(',', '');
  const [ringgit, fraction = ''] = normalized.split('.');
  const fractionInSen = `${fraction}00`.slice(0, 2);
  const amount = BigInt(ringgit ?? '0') * 100n + BigInt(fractionInSen);
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? sen(Number(amount)) : null;
}

export function multiplyRate(amount: Sen, numerator: number, denominator = 100): Sen {
  if (!Number.isSafeInteger(numerator) || numerator < 0 || !Number.isSafeInteger(denominator) || denominator <= 0) {
    throw new Error('Rate must use non-negative safe integer factors and a positive denominator.');
  }
  const divisor = BigInt(denominator);
  const rounded = (BigInt(amount) * BigInt(numerator) + divisor / 2n) / divisor;
  return sen(Number(rounded));
}

export function addMoney(...amounts: Sen[]): Sen {
  return sen(Number(amounts.reduce((sum, amount) => sum + BigInt(amount), 0n)));
}

export function formatRinggit(amount: Sen): string {
  return `RM ${(amount as number / 100).toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

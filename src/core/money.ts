import type { Sen } from './types.js';

export type Minor = bigint;
export type RatePpm = bigint;
export const PPM = 1_000_000n;

const MONEY_PATTERN = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;
const RATE_PATTERN = /^\d+(?:\.\d{1,4})?$/;

export function parseMoney(value: string): Minor | null {
  const trimmed = value.trim();
  if (!MONEY_PATTERN.test(trimmed)) return null;
  const [whole = '0', fraction = ''] = trimmed.replaceAll(',', '').split('.');
  return BigInt(whole) * 100n + BigInt(`${fraction}00`.slice(0, 2));
}

export function parsePercent(value: string): RatePpm | null {
  const normalized = value.trim();
  if (!RATE_PATTERN.test(normalized)) return null;
  const [whole = '0', fraction = ''] = normalized.split('.');
  return BigInt(whole) * 10_000n + BigInt(`${fraction}0000`.slice(0, 4));
}

export function formatMoney(value: Minor): string {
  const absolute = value < 0n ? -value : value;
  const whole = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  return `${value < 0n ? '-' : ''}RM ${whole}.${fraction}`;
}

export function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error('Denominator must be positive.');
  if (numerator < 0n) return -divideHalfUp(-numerator, denominator);
  return (numerator + denominator / 2n) / denominator;
}

export function sen(value: number): Sen {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Money must be a non-negative integer number of sen.');
  }
  return value as Sen;
}

export function parseRinggit(value: string): Sen | null {
  // Retain the bounded EPF API while sharing exact parsing with all scenarios.
  const amount = parseMoney(value);
  return amount !== null && amount <= BigInt(Number.MAX_SAFE_INTEGER) ? sen(Number(amount)) : null;
}

export function multiplyRate(amount: Sen, numerator: number, denominator = 100): Sen {
  if (!Number.isSafeInteger(numerator) || numerator < 0 || !Number.isSafeInteger(denominator) || denominator <= 0) {
    throw new Error('Rate must use non-negative safe integer factors and a positive denominator.');
  }
  const rounded = divideHalfUp(BigInt(amount) * BigInt(numerator), BigInt(denominator));
  return sen(Number(rounded));
}

export function addMoney(...amounts: Sen[]): Sen {
  return sen(Number(amounts.reduce((sum, amount) => sum + BigInt(amount), 0n)));
}

export function formatRinggit(amount: Sen): string {
  return formatMoney(BigInt(amount));
}

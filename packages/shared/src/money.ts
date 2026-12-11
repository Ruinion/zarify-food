/** Money in integer minor units. Never use floats for amounts. */
export interface Money {
  amount: number; // minor units (integer)
  currency: string; // ISO 4217
}

export function money(amount: number, currency: string): Money {
  if (!Number.isInteger(amount)) throw new Error(`Money amount must be an integer, got ${amount}`);
  return { amount, currency };
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amount: a.amount + b.amount, currency: a.currency };
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amount: a.amount - b.amount, currency: a.currency };
}

export function sum(items: Money[], currency: string): Money {
  return items.reduce((acc, m) => add(acc, m), money(0, currency));
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
}

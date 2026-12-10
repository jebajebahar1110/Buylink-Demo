/** Exact, non-negative LKR amounts for display and payment validation. */
export function parseCents(value: unknown): bigint | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value);
  const match = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

export function formatCents(value: bigint | null): string {
  if (value === null || value < 0n) return 'Unavailable';
  const whole = (value / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `LKR ${whole}.${(value % 100n).toString().padStart(2, '0')}`;
}

export function sumCents(values: unknown[]): bigint | null {
  let total = 0n;
  for (const value of values) {
    const parsed = parseCents(value);
    if (parsed === null) return null;
    total += parsed;
  }
  return total;
}

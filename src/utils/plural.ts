/**
 * Selects the Russian plural form for an integer `n`.
 * Example: `plural(5, ['день', 'дня', 'дней'])` -> `'дней'`.
 */
export function plural(
  n: number,
  forms: readonly [one: string, few: string, many: string]
): string {
  const abs = Math.abs(Math.trunc(n)) % 100;
  const n1 = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (n1 > 1 && n1 < 5) return forms[1];
  if (n1 === 1) return forms[0];
  return forms[2];
}

/**
 * Formats a number with its Russian plural form, e.g. `pluralWithCount(3, ['день', 'дня', 'дней'])` -> `'3 дня'`.
 */
export function pluralWithCount(
  n: number,
  forms: readonly [one: string, few: string, many: string]
): string {
  return `${n} ${plural(n, forms)}`;
}

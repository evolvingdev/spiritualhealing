const PAISE_PER_RUPEE = 100;
/** Up to Rs 9,99,999.99: digits, then at most two decimals. No signs, exponents or separators. */
const RUPEES_PATTERN = /^(\d{1,6})(?:\.(\d{1,2}))?$/;

/** The options that show an amount in paise as rupees, without ".00" on whole amounts. */
export function moneyFormat(amountMinor: number) {
  return {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: amountMinor % PAISE_PER_RUPEE === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  } as const;
}

export interface NumberFormatter {
  number(value: number, options: ReturnType<typeof moneyFormat>): string;
}

export function formatMoney(format: NumberFormatter, amountMinor: number): string {
  // Dividing is safe for display; amounts are never calculated with outside whole paise.
  return format.number(amountMinor / PAISE_PER_RUPEE, moneyFormat(amountMinor));
}

/** Reads a typed amount of rupees as whole paise, without floating point. Null if it is not one. */
export function rupeesToPaise(text: string): number | null {
  const match = RUPEES_PATTERN.exec(text.trim());
  if (match === null) {
    return null;
  }
  const [, rupees = '0', paise = ''] = match;
  return Number(rupees) * PAISE_PER_RUPEE + Number(paise.padEnd(2, '0'));
}

/** The reverse, for filling in a form: `150000` is "1500", `99950` is "999.50". */
export function paiseToRupees(amountMinor: number): string {
  const rupees = String(Math.trunc(amountMinor / PAISE_PER_RUPEE));
  const paise = amountMinor % PAISE_PER_RUPEE;
  return paise === 0 ? rupees : `${rupees}.${String(paise).padStart(2, '0')}`;
}

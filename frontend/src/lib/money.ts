// Money is integer paise. Rupee text is converted digit by digit, never by
// multiplying a decimal number.

export const MAX_PAISE = 1_000_000_000;

// Plain digits, 1,234,567 grouping or Indian 12,34,567 grouping. Anything else
// with a comma is rejected, so "12,50" is never read as 1250 rupees.
const WHOLE_RUPEES = /^(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})$/;

/** Returns paise (zero or more, at most MAX_PAISE), or null if not a valid amount. */
export function parseRupees(input: string): number | null {
  const text = input.trim().replace(/^₹\s*/, '');
  const match = /^([\d,]*)(?:\.(\d{0,2}))?$/.exec(text);
  if (!match) return null;
  const whole = match[1] ?? '';
  const fraction = match[2] ?? '';
  if (whole === '' && fraction === '') return null;
  if (whole !== '' && !WHOLE_RUPEES.test(whole)) return null;

  const rupees = Number(whole.replaceAll(',', '') || '0');
  const paise = rupees * 100 + Number(fraction.padEnd(2, '0'));
  return paise <= MAX_PAISE ? paise : null;
}

function split(paise: number) {
  const absolute = Math.abs(paise);
  const fraction = absolute % 100;
  return { rupees: (absolute - fraction) / 100, fraction: String(fraction).padStart(2, '0') };
}

export function formatPaise(paise: number): string {
  const { rupees, fraction } = split(paise);
  const decimals = fraction === '00' ? '' : `.${fraction}`;
  return `${paise < 0 ? '-' : ''}₹${rupees.toLocaleString('en-IN')}${decimals}`;
}

/** Plain text for pre-filling an amount field. Expects zero or more. */
export function paiseToInput(paise: number): string {
  const { rupees, fraction } = split(paise);
  return fraction === '00' ? String(rupees) : `${rupees}.${fraction}`;
}

// Exact arithmetic on the backend's decimal strings (Python Decimal, up to 4 places).
// Used only for the factual headline; every official total still comes from the backend.

const SCALE = 4;
const FACTOR = BigInt(10 ** SCALE);
export const ZERO = BigInt(0);
const TEN_THOUSAND = BigInt(10000);

export function toUnits(value: string | null | undefined): bigint | null {
  if (value == null) return null;
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const units = BigInt(whole) * FACTOR + BigInt((fraction + "0".repeat(SCALE)).slice(0, SCALE));
  return sign ? -units : units;
}

export function formatUnits(units: bigint): string {
  const negative = units < ZERO;
  const abs = negative ? -units : units;
  const whole = abs / FACTOR;
  const fraction = (abs % FACTOR).toString().padStart(SCALE, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

/** "275.5000" → "275.5", "600.0000" → "600". Leaves non-numeric input untouched. */
export function formatAmount(value: string | null | undefined): string {
  const units = toUnits(value);
  return units == null ? (value ?? "—") : formatUnits(units);
}

export function sumUnits(values: (string | null | undefined)[]): bigint {
  return values.reduce<bigint>((total, value) => total + (toUnits(value) ?? ZERO), ZERO);
}

export const minUnits = (...values: (bigint | null)[]) =>
  values.filter((v): v is bigint => v != null).reduce((a, b) => (b < a ? b : a));

/** Share of `part` in `whole` as a number in [0, 1]; visual use only. */
export function ratio(part: string | null | undefined, whole: string | null | undefined): number {
  const p = toUnits(part), w = toUnits(whole);
  if (p == null || w == null || w <= ZERO) return 0;
  return Math.max(0, Math.min(1, Number((p * TEN_THOUSAND) / w) / 10000));
}

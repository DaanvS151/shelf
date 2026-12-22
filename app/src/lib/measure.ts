/** A width somebody typed. */

export const LIKE_THIS = 'Give the width in centimetres, such as 80';

const TO_CM: Record<string, number> = { '': 1, cm: 1, mm: 0.1, m: 100 };

/** "80", "80cm", "80,5 cm", "800 mm" and "0.8 m" in centimetres; undefined when it can't be the width of a place for books. */
export function centimetres(typed: string): number | undefined {
  const [, number, unit = ''] = /^\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|m)?\.?\s*$/i.exec(typed) ?? [];
  const cm = Math.round(Number(number?.replace(',', '.')) * TO_CM[unit.toLowerCase()] * 10) / 10;
  return cm >= 15 && cm <= 1500 ? cm : undefined;
}

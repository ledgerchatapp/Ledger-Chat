/**
 * Safe number formatting utilities to prevent crashes from null/undefined values
 */

/**
 * Safely converts a number to a fixed decimal string
 * @param value - The value to format (can be null, undefined, or NaN)
 * @param decimals - Number of decimal places (default: 2)
 * @param fallback - Fallback value when input is invalid (default: "0")
 * @returns Formatted string or fallback
 */
export function safeToFixed(
  value: number | string | null | undefined,
  decimals: number = 2,
  fallback: string = "0"
): string {
  if (value === null || value === undefined) {
    return fallback;
  }

  // Handle Prisma Decimal or other objects with toString()
  let valToParse = value;
  if (value && typeof value === 'object' && 'toString' in value) {
    valToParse = (value as any).toString();
  }

  const num = typeof valToParse === 'string' ? parseFloat(valToParse) : valToParse as number;

  if (isNaN(num) || !isFinite(num)) {
    return fallback;
  }

  if (num === 0) return "0";

  let formatted = num.toFixed(decimals);
  if (decimals > 2 && formatted.includes('.')) {
    formatted = formatted.replace(/0+$/, '');
    if (formatted.endsWith('.')) {
      formatted = formatted.slice(0, -1);
    }
  }

  return formatted;
}


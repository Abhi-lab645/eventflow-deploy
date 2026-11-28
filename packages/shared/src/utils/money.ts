/**
 * BigInt JSON serialization patch and Indian Rupee / Paise money utility.
 *
 * In EventFlow, all currency is represented as BigInt Paise (1 Rupee = 100 Paise)
 * to eliminate floating-point rounding errors in budgets, transactions, and settlements.
 */

declare global {
  interface BigInt {
    toJSON(): string;
  }
}

/**
 * Patches BigInt.prototype to provide safe JSON serialization.
 * Returns the BigInt value as a string when passed to JSON.stringify().
 */
export function patchBigIntSerialization(): void {
  if (typeof (BigInt.prototype as unknown as { toJSON?: unknown }).toJSON !== "function") {
    Object.defineProperty(BigInt.prototype, "toJSON", {
      value: function (this: bigint): string {
        return this.toString();
      },
      writable: true,
      configurable: true,
    });
  }
}

// Auto-apply serialization patch on import
patchBigIntSerialization();

/**
 * JSON replacer function to serialize BigInt primitives into strings.
 */
export function bigIntReplacer(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

/**
 * Serializes an object or value to a JSON string, safely encoding any BigInt fields.
 */
export function stringifyWithBigInt(value: unknown, space?: number | string): string {
  return JSON.stringify(value, bigIntReplacer, space);
}

/**
 * Converts Indian Rupees to Paise (BigInt).
 * 1 Rupee = 100 Paise.
 *
 * @example
 * rupeesToPaise(100) // 10000n
 * rupeesToPaise(12.5) // 1250n
 * rupeesToPaise("1,250.75") // 125075n
 */
export function rupeesToPaise(rupees: number | string | bigint): bigint {
  if (typeof rupees === "bigint") {
    return rupees * 100n;
  }

  if (typeof rupees === "string") {
    const cleaned = rupees.replace(/,/g, "").replace(/₹/g, "").trim();
    if (cleaned === "") {
      throw new TypeError("Cannot convert empty string to Paise");
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
      throw new TypeError(`Invalid currency string: "${rupees}"`);
    }
    return BigInt(Math.round(parsed * 100));
  }

  if (typeof rupees === "number") {
    if (!Number.isFinite(rupees)) {
      throw new TypeError(`Rupees value must be finite: ${rupees}`);
    }
    return BigInt(Math.round(rupees * 100));
  }

  throw new TypeError(`Unsupported type for rupees: ${typeof rupees}`);
}

/**
 * Converts Paise (BigInt, number, or string) to Indian Rupees as a floating-point number.
 *
 * @example
 * paiseToRupees(10000n) // 100
 * paiseToRupees(1250n) // 12.5
 */
export function paiseToRupees(paise: bigint | number | string): number {
  const p = typeof paise === "bigint" ? paise : BigInt(paise);
  return Number(p) / 100;
}

/**
 * Formats Paise (BigInt, number, or string) into an Indian Rupee currency string
 * conforming to the format ₹XX,XXX.XX.
 *
 * @example
 * formatPaise(500000n) // "₹5,000.00"
 * formatPaise(12345678n) // "₹1,23,456.78"
 */
export function formatPaise(
  paise: bigint | number | string,
  options?: {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
  },
): string {
  const p = typeof paise === "bigint" ? paise : BigInt(paise);
  const rupees = Number(p) / 100;

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: options?.minimumFractionDigits ?? 2,
    maximumFractionDigits: options?.maximumFractionDigits ?? 2,
  })
    .format(rupees)
    .replace(/\u00A0/g, " ")
    .replace(/\u202F/g, " ");
}

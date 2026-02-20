import { ValueTransformer } from 'typeorm';
import Decimal from 'decimal.js';

/**
 * TypeORM column transformer that converts between:
 *   DB (string / numeric) ↔ Application (Decimal from decimal.js)
 *
 * This prevents floating-point precision loss when handling money.
 */
export class DecimalTransformer implements ValueTransformer {
  /**
   * Write to DB – convert Decimal to string with 2 decimal places.
   */
  to(value: Decimal | string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Decimal) return value.toFixed(2);
    return new Decimal(value).toFixed(2);
  }

  /**
   * Read from DB – convert DB string to Decimal instance.
   */
  from(value: string | null | undefined): Decimal | null {
    if (value === null || value === undefined) return null;
    return new Decimal(value);
  }
}

/**
 * Singleton instance to reuse across entities.
 */
export const decimalTransformer = new DecimalTransformer();

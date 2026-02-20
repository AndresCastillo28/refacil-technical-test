import Decimal from 'decimal.js';
import { DecimalTransformer } from '../../src/common/utils/decimal.transformer';

describe('DecimalTransformer', () => {
  const transformer = new DecimalTransformer();

  describe('to() — app → DB', () => {
    it('should convert a Decimal to a string with 2 decimal places', () => {
      const result = transformer.to(new Decimal('10.5'));
      expect(result).toBe('10.50');
    });

    it('should convert a string to a 2-decimal string', () => {
      const result = transformer.to('123.456');
      expect(result).toBe('123.46');
    });

    it('should return null for null input', () => {
      expect(transformer.to(null)).toBeNull();
    });

    it('should return null for undefined input', () => {
      expect(transformer.to(undefined)).toBeNull();
    });

    it('should handle zero correctly', () => {
      expect(transformer.to(new Decimal('0'))).toBe('0.00');
    });
  });

  describe('from() — DB → app', () => {
    it('should convert a string to a Decimal', () => {
      const result = transformer.from('100.50');
      expect(result).toBeInstanceOf(Decimal);
      expect(result!.toFixed(2)).toBe('100.50');
    });

    it('should return null for null input', () => {
      expect(transformer.from(null)).toBeNull();
    });

    it('should return null for undefined input', () => {
      expect(transformer.from(undefined)).toBeNull();
    });

    it('should handle precision correctly — 0.1 + 0.2 = 0.3', () => {
      const a = transformer.from('0.10')!;
      const b = transformer.from('0.20')!;
      const sum = a.plus(b);
      expect(sum.eq(new Decimal('0.30'))).toBe(true);
    });

    it('should preserve large values', () => {
      const result = transformer.from('999999999999999.99');
      expect(result!.toFixed(2)).toBe('999999999999999.99');
    });
  });
});

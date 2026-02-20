import { ApiProperty } from '@nestjs/swagger';
import {
  IsUUID,
  IsString,
  IsIn,
  IsISO8601,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';
import Decimal from 'decimal.js';

/**
 * Custom validator: ensures the string parses as a positive decimal number.
 */
@ValidatorConstraint({ name: 'isPositiveDecimal', async: false })
export class IsPositiveDecimal implements ValidatorConstraintInterface {
  validate(value: any, _args: ValidationArguments): boolean {
    if (typeof value !== 'string') return false;
    try {
      const d = new Decimal(value);
      return d.isPositive() && d.greaterThan(0);
    } catch {
      return false;
    }
  }

  defaultMessage(_args: ValidationArguments): string {
    return 'amount must be a positive decimal number string (e.g. "10.50")';
  }
}

export class CreateTransactionDto {
  @ApiProperty({
    example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    description: 'Client-generated UUID for idempotency',
  })
  @IsUUID('4')
  transaction_id: string;

  @ApiProperty({
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    description: 'UUID of the wallet owner',
  })
  @IsUUID('4')
  user_id: string;

  @ApiProperty({
    example: '10.50',
    description: 'Transaction amount as a decimal string (must be > 0)',
  })
  @IsString()
  @Validate(IsPositiveDecimal)
  amount: string;

  @ApiProperty({
    example: 'deposit',
    enum: ['deposit', 'withdraw'],
    description: 'Transaction type',
  })
  @IsIn(['deposit', 'withdraw'])
  type: 'deposit' | 'withdraw';

  @ApiProperty({
    example: '2026-02-19T12:34:56Z',
    description: 'ISO-8601 timestamp of the transaction',
  })
  @IsISO8601({ strict: true })
  timestamp: string;
}

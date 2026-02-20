import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateTransactionDto } from '../../src/transactions/dto/create-transaction.dto';

// Helper: plainToInstance with proper typing for validation
function toDto(plain: Record<string, any>): CreateTransactionDto {
  return plainToInstance(CreateTransactionDto, plain);
}

describe('CreateTransactionDto', () => {
  const validPayload = {
    transaction_id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    user_id: 'b3d7c2e1-4a5f-4c90-8bcd-1234567890ab',
    amount: '10.50',
    type: 'deposit',
    timestamp: '2026-02-19T12:34:56Z',
  };

  it('should pass validation with a valid payload', async () => {
    const dto = toDto(validPayload);
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });

  it('should fail when transaction_id is not a UUID', async () => {
    const dto = toDto({
      ...validPayload,
      transaction_id: 'not-a-uuid',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const txIdError = errors.find((e) => e.property === 'transaction_id');
    expect(txIdError).toBeDefined();
  });

  it('should fail when user_id is missing', async () => {
    const { user_id, ...rest } = validPayload;
    const dto = toDto(rest);
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const userIdError = errors.find((e) => e.property === 'user_id');
    expect(userIdError).toBeDefined();
  });

  it('should fail when amount is zero', async () => {
    const dto = toDto({
      ...validPayload,
      amount: '0',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const amountError = errors.find((e) => e.property === 'amount');
    expect(amountError).toBeDefined();
  });

  it('should fail when amount is negative', async () => {
    const dto = toDto({
      ...validPayload,
      amount: '-5.25',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const amountError = errors.find((e) => e.property === 'amount');
    expect(amountError).toBeDefined();
  });

  it('should fail when amount is not a number string', async () => {
    const dto = toDto({
      ...validPayload,
      amount: 'abc',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('should fail when type is invalid', async () => {
    const dto = toDto({
      ...validPayload,
      type: 'transfer',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const typeError = errors.find((e) => e.property === 'type');
    expect(typeError).toBeDefined();
  });

  it('should fail when timestamp is invalid ISO-8601', async () => {
    const dto = toDto({
      ...validPayload,
      timestamp: '19-02-2026',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const tsError = errors.find((e) => e.property === 'timestamp');
    expect(tsError).toBeDefined();
  });

  it('should pass with type "withdraw"', async () => {
    const dto = toDto({
      ...validPayload,
      type: 'withdraw',
    });
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });

  it('should accept large decimal amounts', async () => {
    const dto = toDto({
      ...validPayload,
      amount: '999999999999999.99',
    });
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });

  it('should fail when amount is a number (not string)', async () => {
    const dto = toDto({
      ...validPayload,
      amount: 10.5,
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});

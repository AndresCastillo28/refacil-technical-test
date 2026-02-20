import { ApiProperty } from '@nestjs/swagger';

export class TransactionDataDto {
  @ApiProperty({ example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  transaction_id: string;

  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  user_id: string;

  @ApiProperty({ example: '10.50' })
  amount: string;

  @ApiProperty({ example: 'deposit', enum: ['deposit', 'withdraw'] })
  type: string;

  @ApiProperty({ example: '2026-02-19T12:34:56.000Z' })
  timestamp: string;

  @ApiProperty({ example: '2026-02-19T12:34:56.123Z' })
  created_at: string;
}

export class BalanceDataDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  user_id: string;

  @ApiProperty({ example: '1250.75' })
  balance: string;

  @ApiProperty({ example: '2026-02-19T12:34:56.000Z' })
  updated_at: string;
}

export class ProcessTransactionResponseDto {
  @ApiProperty({ type: TransactionDataDto })
  transaction: TransactionDataDto;

  @ApiProperty({ type: BalanceDataDto })
  balance: BalanceDataDto;
}

export class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  size: number;

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 3 })
  totalPages: number;
}

export class PaginatedTransactionsResponseDto {
  @ApiProperty({ type: [TransactionDataDto] })
  data: TransactionDataDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}

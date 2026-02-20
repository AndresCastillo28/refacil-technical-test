import { ApiProperty } from '@nestjs/swagger';

export class BalanceResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  user_id: string;

  @ApiProperty({ example: '1250.75', description: 'Current balance as decimal string' })
  balance: string;

  @ApiProperty({ example: '2026-02-19T12:34:56.000Z' })
  updated_at: string;
}

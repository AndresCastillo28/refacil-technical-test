import { ApiProperty } from '@nestjs/swagger';

export class AlertResponseDto {
  @ApiProperty({ example: 'e1d2c3b4-a5f6-7890-abcd-ef1234567890' })
  id: string;

  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  user_id: string;

  @ApiProperty({ example: 'HIGH_AMOUNT_FREQUENCY' })
  rule: string;

  @ApiProperty({
    example: {
      count: 3,
      window_seconds: 120,
      amounts: ['1500.00', '2000.00', '1200.00'],
      transaction_ids: ['uuid1', 'uuid2', 'uuid3'],
    },
  })
  details: Record<string, any>;

  @ApiProperty({ example: '2026-02-19T12:34:56.123Z' })
  created_at: string;
}

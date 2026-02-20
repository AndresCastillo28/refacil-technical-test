import { ApiProperty } from '@nestjs/swagger';

export class ErrorResponseDto {
  @ApiProperty({
    example: 'VALIDATION_ERROR',
    enum: ['INSUFFICIENT_FUNDS', 'VALIDATION_ERROR', 'DUPLICATE_TX', 'NOT_FOUND', 'INTERNAL_ERROR'],
    description: 'Machine-readable error code',
  })
  code: string;

  @ApiProperty({ example: 'Validation failed', description: 'Human-readable message' })
  message: string;

  @ApiProperty({
    example: { errors: ['amount must be a positive number'] },
    required: false,
    description: 'Additional error details',
  })
  details?: Record<string, any>;
}

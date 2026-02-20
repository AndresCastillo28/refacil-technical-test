import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { BalanceResponseDto } from './dto/balance-response.dto';
import { ErrorResponseDto } from '../common/dto/error-response.dto';

@ApiTags('Balance')
@Controller('balance')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(':user_id')
  @ApiOperation({ summary: 'Get user balance' })
  @ApiParam({ name: 'user_id', type: 'string', description: 'UUID of the user' })
  @ApiResponse({ status: 200, description: 'Current balance', type: BalanceResponseDto })
  @ApiResponse({ status: 404, description: 'User not found', type: ErrorResponseDto })
  async getBalance(@Param('user_id') userId: string): Promise<BalanceResponseDto> {
    return this.usersService.getBalance(userId);
  }
}

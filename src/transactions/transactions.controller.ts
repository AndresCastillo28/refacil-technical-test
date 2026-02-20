import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { TransactionsService } from './transactions.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { TransactionQueryDto } from './dto/transaction-query.dto';
import {
  ProcessTransactionResponseDto,
  PaginatedTransactionsResponseDto,
} from './dto/transaction-response.dto';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor';

@ApiTags('Transactions')
@Controller('transactions')
@UseInterceptors(LoggingInterceptor)
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Process a transaction (deposit / withdraw)' })
  @ApiBody({ type: CreateTransactionDto })
  @ApiResponse({
    status: 201,
    description: 'Transaction processed successfully',
    type: ProcessTransactionResponseDto,
  })
  @ApiResponse({
    status: 200,
    description: 'Idempotent duplicate — transaction already processed',
    type: ProcessTransactionResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error', type: ErrorResponseDto })
  @ApiResponse({ status: 409, description: 'Insufficient funds', type: ErrorResponseDto })
  async processTransaction(
    @Body() dto: CreateTransactionDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ProcessTransactionResponseDto> {
    const { result, isIdempotent } = await this.transactionsService.processTransaction(dto);

    if (isIdempotent) {
      res.status(HttpStatus.OK);
    } else {
      res.status(HttpStatus.CREATED);
    }

    return result;
  }

  @Get()
  @ApiOperation({ summary: 'Get paginated transaction history for a user' })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of transactions',
    type: PaginatedTransactionsResponseDto,
  })
  async getTransactions(
    @Query() query: TransactionQueryDto,
  ): Promise<PaginatedTransactionsResponseDto> {
    return this.transactionsService.getTransactions(query.user_id, query.page, query.size);
  }
}

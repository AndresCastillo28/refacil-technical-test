import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import Decimal from 'decimal.js';

import { Transaction } from './entities/transaction.entity';
import { User } from '../users/entities/user.entity';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import {
  ProcessTransactionResponseDto,
  PaginatedTransactionsResponseDto,
  TransactionDataDto,
} from './dto/transaction-response.dto';
import { AlertsService } from '../alerts/alerts.service';

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly alertsService: AlertsService,
  ) {}

  /**
   * Process a transaction (deposit / withdraw) with:
   *  - Idempotency (duplicate transaction_id returns cached result)
   *  - Pessimistic write lock on user row
   *  - Atomic balance update
   *  - Fraud detection
   */
  async processTransaction(
    dto: CreateTransactionDto,
  ): Promise<{ result: ProcessTransactionResponseDto; isIdempotent: boolean }> {
    const amount = new Decimal(dto.amount);

    // ── 1. Idempotency check ──
    const existingTx = await this.txRepo.findOne({
      where: { transaction_id: dto.transaction_id },
    });

    if (existingTx) {
      this.logger.log({
        msg: 'Idempotent duplicate detected',
        transaction_id: dto.transaction_id,
        user_id: dto.user_id,
      });

      const user = await this.userRepo.findOne({ where: { user_id: dto.user_id } });
      return {
        result: {
          transaction: this.toTransactionDto(existingTx),
          balance: {
            user_id: dto.user_id,
            balance: user ? user.balance.toFixed(2) : '0.00',
            updated_at: user ? user.updated_at.toISOString() : new Date().toISOString(),
          },
        },
        isIdempotent: true,
      };
    }

    // ── 2. Start DB transaction ──
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction('SERIALIZABLE');

    try {
      const manager = queryRunner.manager;

      // ── 3. Upsert user + pessimistic lock ──
      // Insert user if not exists
      await manager
        .createQueryBuilder()
        .insert()
        .into(User)
        .values({
          user_id: dto.user_id,
          balance: new Decimal('0.00'),
        })
        .orIgnore()
        .execute();

      // Lock user row for update
      const user = await manager.findOne(User, {
        where: { user_id: dto.user_id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) {
        throw new Error(`User ${dto.user_id} not found after upsert`);
      }

      const currentBalance = new Decimal(user.balance.toString());

      // ── 4. Business logic ──
      let newBalance: Decimal;

      if (dto.type === 'deposit') {
        newBalance = currentBalance.plus(amount);
      } else {
        // withdraw
        if (currentBalance.lessThan(amount)) {
          this.logger.warn({
            msg: 'Insufficient funds attempt',
            user_id: dto.user_id,
            transaction_id: dto.transaction_id,
            current_balance: currentBalance.toFixed(2),
            requested_amount: amount.toFixed(2),
          });

          // Release the lock by committing (no changes made)
          await queryRunner.commitTransaction();

          throw new HttpException(
            {
              code: 'INSUFFICIENT_FUNDS',
              message: `Insufficient funds. Current balance: ${currentBalance.toFixed(2)}, requested: ${amount.toFixed(2)}`,
              details: {
                current_balance: currentBalance.toFixed(2),
                requested_amount: amount.toFixed(2),
              },
            },
            HttpStatus.CONFLICT,
          );
        }
        newBalance = currentBalance.minus(amount);
      }

      // ── 5. Update balance ──
      await manager
        .createQueryBuilder()
        .update(User)
        .set({
          balance: newBalance,
          updated_at: new Date(),
        })
        .where('user_id = :userId', { userId: dto.user_id })
        .execute();

      // ── 6. Insert transaction ──
      const transaction = manager.create(Transaction, {
        transaction_id: dto.transaction_id,
        user_id: dto.user_id,
        amount: amount,
        type: dto.type,
        timestamp: new Date(dto.timestamp),
      });

      await manager.save(Transaction, transaction);

      // ── 7. Commit ──
      await queryRunner.commitTransaction();

      this.logger.log({
        msg: 'Transaction processed successfully',
        transaction_id: dto.transaction_id,
        user_id: dto.user_id,
        type: dto.type,
        amount: amount.toFixed(2),
        new_balance: newBalance.toFixed(2),
      });

      // ── 8. Fraud check (post-commit, non-blocking) ──
      this.alertsService
        .checkFraud(dto.user_id, amount, dto.transaction_id)
        .catch((err) => this.logger.error({ msg: 'Fraud check failed', error: err.message }));

      return {
        result: {
          transaction: this.toTransactionDto(transaction),
          balance: {
            user_id: dto.user_id,
            balance: newBalance.toFixed(2),
            updated_at: new Date().toISOString(),
          },
        },
        isIdempotent: false,
      };
    } catch (error) {
      // Only rollback if the transaction hasn't been committed yet
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Get paginated transaction history for a user.
   */
  async getTransactions(
    userId: string,
    page: number = 1,
    size: number = 20,
  ): Promise<PaginatedTransactionsResponseDto> {
    const skip = (page - 1) * size;

    const [transactions, total] = await this.txRepo.findAndCount({
      where: { user_id: userId },
      order: { timestamp: 'DESC' },
      skip,
      take: size,
    });

    return {
      data: transactions.map((tx) => this.toTransactionDto(tx)),
      meta: {
        page,
        size,
        total,
        totalPages: Math.ceil(total / size),
      },
    };
  }

  private toTransactionDto(tx: Transaction): TransactionDataDto {
    const amount = tx.amount as unknown;
    const amountStr =
      amount instanceof Decimal ? amount.toFixed(2) : new Decimal(String(amount)).toFixed(2);
    return {
      transaction_id: tx.transaction_id,
      user_id: tx.user_id,
      amount: amountStr,
      type: tx.type,
      timestamp: tx.timestamp instanceof Date ? tx.timestamp.toISOString() : String(tx.timestamp),
      created_at:
        tx.created_at instanceof Date ? tx.created_at.toISOString() : String(tx.created_at),
    };
  }
}

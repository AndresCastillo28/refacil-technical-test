import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import Decimal from 'decimal.js';

import { Alert } from './entities/alert.entity';
import { Transaction } from '../transactions/entities/transaction.entity';

@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);

  private readonly highAmount: number;
  private readonly windowSeconds: number;
  private readonly threshold: number;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Alert)
    private readonly alertRepo: Repository<Alert>,
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
  ) {
    this.highAmount = this.configService.get<number>('FRAUD_HIGH_AMOUNT', 1000);
    this.windowSeconds = this.configService.get<number>('FRAUD_WINDOW_SECONDS', 120);
    this.threshold = this.configService.get<number>('FRAUD_THRESHOLD', 3);
  }

  /**
   * Check if a user triggers the HIGH_AMOUNT_FREQUENCY fraud rule.
   *
   * Rule: If a user makes >= THRESHOLD transactions with amount >= HIGH_AMOUNT
   * within the last WINDOW_SECONDS, generate a FRAUD_ALERT.
   */
  async checkFraud(userId: string, amount: Decimal, transactionId: string): Promise<void> {
    // Only check if this transaction itself is high-amount
    if (amount.lessThan(this.highAmount)) {
      return;
    }

    const windowStart = new Date(Date.now() - this.windowSeconds * 1000);

    // Query recent high-amount transactions for this user
    const recentHighTxs = await this.txRepo
      .createQueryBuilder('tx')
      .where('tx.user_id = :userId', { userId })
      .andWhere('tx.amount >= :highAmount', { highAmount: this.highAmount })
      .andWhere('tx.created_at >= :windowStart', { windowStart })
      .orderBy('tx.created_at', 'DESC')
      .getMany();

    if (recentHighTxs.length >= this.threshold) {
      const alertDetails = {
        count: recentHighTxs.length,
        window_seconds: this.windowSeconds,
        threshold: this.threshold,
        amounts: recentHighTxs.map((tx) => {
          const amt = tx.amount as unknown;
          return amt instanceof Decimal ? amt.toFixed(2) : new Decimal(String(amt)).toFixed(2);
        }),
        transaction_ids: recentHighTxs.map((tx) => tx.transaction_id),
        triggered_by: transactionId,
      };

      this.logger.warn({
        msg: 'FRAUD_ALERT',
        rule: 'HIGH_AMOUNT_FREQUENCY',
        user_id: userId,
        ...alertDetails,
      });

      // Persist alert
      const alert = this.alertRepo.create({
        user_id: userId,
        rule: 'HIGH_AMOUNT_FREQUENCY',
        details: alertDetails,
      });

      await this.alertRepo.save(alert);
    }
  }

  /**
   * Get all alerts for a user.
   */
  async getAlerts(userId: string): Promise<Alert[]> {
    return this.alertRepo.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';
import Decimal from 'decimal.js';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  /**
   * Find user or create a new one with zero balance.
   * Must be called inside a transactional EntityManager.
   */
  async findOrCreate(userId: string, manager: EntityManager): Promise<User> {
    // Attempt INSERT … ON CONFLICT DO NOTHING
    await manager
      .createQueryBuilder()
      .insert()
      .into(User)
      .values({
        user_id: userId,
        balance: new Decimal('0.00'),
      })
      .orIgnore() // ON CONFLICT DO NOTHING
      .execute();

    // Now fetch with pessimistic write lock
    const user = await manager.findOne(User, {
      where: { user_id: userId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!user) {
      throw new Error(`User ${userId} not found after upsert — this should never happen`);
    }

    return user;
  }

  /**
   * Get balance for a user (public API).
   */
  async getBalance(
    userId: string,
  ): Promise<{ user_id: string; balance: string; updated_at: string }> {
    const user = await this.userRepo.findOne({ where: { user_id: userId } });

    if (!user) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: `User ${userId} not found`,
      });
    }

    return {
      user_id: user.user_id,
      balance: user.balance.toFixed(2),
      updated_at: user.updated_at.toISOString(),
    };
  }
}

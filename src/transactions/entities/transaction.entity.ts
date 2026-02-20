import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import Decimal from 'decimal.js';
import { decimalTransformer } from '../../common/utils/decimal.transformer';
import { User } from '../../users/entities/user.entity';

@Entity('transactions')
@Index('idx_tx_user_timestamp', ['user_id', 'timestamp'])
export class Transaction {
  @PrimaryColumn({ type: 'uuid' })
  transaction_id: string;

  @Column({ type: 'varchar', length: 36 })
  user_id: string;

  @Column({
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount: Decimal;

  @Column({ type: 'varchar', length: 10 })
  type: 'deposit' | 'withdraw';

  @Column({ type: 'timestamptz' })
  timestamp: Date;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  created_at: Date;

  // ── Relations ──
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}

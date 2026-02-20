import { Entity, PrimaryColumn, Column, UpdateDateColumn } from 'typeorm';
import Decimal from 'decimal.js';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

@Entity('users')
export class User {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  user_id: string;

  @Column({
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  balance: Decimal;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updated_at: Date;
}

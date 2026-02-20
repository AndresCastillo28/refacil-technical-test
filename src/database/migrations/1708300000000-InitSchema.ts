import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitSchema1708300000000 implements MigrationInterface {
  name = 'InitSchema1708300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Users table ──
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "user_id"    VARCHAR(36)    PRIMARY KEY,
        "balance"    NUMERIC(18,2)  NOT NULL DEFAULT 0.00,
        "updated_at" TIMESTAMPTZ    NOT NULL DEFAULT NOW()
      );
    `);

    // ── Transactions table ──
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "transactions" (
        "transaction_id" UUID           PRIMARY KEY,
        "user_id"        VARCHAR(36)    NOT NULL,
        "amount"         NUMERIC(18,2)  NOT NULL,
        "type"           VARCHAR(10)    NOT NULL,
        "timestamp"      TIMESTAMPTZ    NOT NULL,
        "created_at"     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

        CONSTRAINT "fk_transactions_user"
          FOREIGN KEY ("user_id") REFERENCES "users" ("user_id") ON DELETE CASCADE,

        CONSTRAINT "chk_transactions_amount_positive"
          CHECK ("amount" > 0),

        CONSTRAINT "chk_transactions_type"
          CHECK ("type" IN ('deposit', 'withdraw'))
      );
    `);

    // ── Index: transactions by user + timestamp DESC ──
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_tx_user_timestamp"
        ON "transactions" ("user_id", "timestamp" DESC);
    `);

    // ── Alerts table (fraud detection) ──
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "alerts" (
        "id"         UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"    VARCHAR(36)    NOT NULL,
        "rule"       VARCHAR(50)    NOT NULL,
        "details"    JSONB          NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMPTZ    NOT NULL DEFAULT NOW()
      );
    `);

    // ── Index: alerts by user ──
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_alerts_user"
        ON "alerts" ("user_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "alerts";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "transactions";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users";`);
  }
}

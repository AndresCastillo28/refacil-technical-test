import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { randomUUID } from 'crypto';
import { AppModule } from '../../src/app.module';

/**
 * Concurrency safety test:
 *
 * Scenario:
 *   1. Deposit 100.00 for a user.
 *   2. Fire 2 concurrent withdraw requests of 80.00 each (via Promise.all).
 *   3. Exactly ONE should succeed (201), the other should fail (409 INSUFFICIENT_FUNDS).
 *   4. Final balance must be 20.00 — never negative.
 */
describe('Concurrency (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('two concurrent withdrawals should not make balance negative', async () => {
    const userId = randomUUID();

    // Step 1: Deposit 100.00
    await request(app.getHttpServer())
      .post('/transactions')
      .send({
        transaction_id: randomUUID(),
        user_id: userId,
        amount: '100.00',
        type: 'deposit',
        timestamp: '2026-02-19T12:00:00Z',
      })
      .expect(201);

    // Step 2: Two concurrent withdrawals of 80.00 each
    const withdraw1 = request(app.getHttpServer()).post('/transactions').send({
      transaction_id: randomUUID(),
      user_id: userId,
      amount: '80.00',
      type: 'withdraw',
      timestamp: '2026-02-19T12:00:01Z',
    });

    const withdraw2 = request(app.getHttpServer()).post('/transactions').send({
      transaction_id: randomUUID(),
      user_id: userId,
      amount: '80.00',
      type: 'withdraw',
      timestamp: '2026-02-19T12:00:02Z',
    });

    const [res1, res2] = await Promise.all([withdraw1, withdraw2]);

    const statuses = [res1.status, res2.status].sort();

    // One should succeed (201), one should fail (409)
    expect(statuses).toEqual([201, 409]);

    // Step 3: Verify final balance is exactly 20.00
    const balanceRes = await request(app.getHttpServer()).get(`/balance/${userId}`).expect(200);

    expect(balanceRes.body.balance).toBe('20.00');
  });

  it('multiple concurrent deposits should all succeed', async () => {
    const userId = randomUUID();

    // 5 concurrent deposits of 10.00 each
    const deposits = Array.from({ length: 5 }, () =>
      request(app.getHttpServer()).post('/transactions').send({
        transaction_id: randomUUID(),
        user_id: userId,
        amount: '10.00',
        type: 'deposit',
        timestamp: new Date().toISOString(),
      }),
    );

    const results = await Promise.all(deposits);

    // All should succeed
    results.forEach((res) => {
      expect(res.status).toBe(201);
    });

    // Final balance should be 50.00
    const balanceRes = await request(app.getHttpServer()).get(`/balance/${userId}`).expect(200);

    expect(balanceRes.body.balance).toBe('50.00');
  });
});

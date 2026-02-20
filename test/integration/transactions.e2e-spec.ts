import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { randomUUID } from 'crypto';
import { AppModule } from '../../src/app.module';

describe('Transactions (e2e)', () => {
  let app: INestApplication;
  const userId = randomUUID();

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

  // ─── Test 1: Deposit updates balance ───
  it('POST /transactions — deposit should update balance', async () => {
    const txId = randomUUID();
    const res = await request(app.getHttpServer())
      .post('/transactions')
      .send({
        transaction_id: txId,
        user_id: userId,
        amount: '250.00',
        type: 'deposit',
        timestamp: '2026-02-19T10:00:00Z',
      })
      .expect(201);

    expect(res.body.transaction.transaction_id).toBe(txId);
    expect(res.body.transaction.type).toBe('deposit');
    expect(res.body.balance.user_id).toBe(userId);
    expect(res.body.balance.balance).toBe('250.00');
  });

  // ─── Test 2: Withdraw updates balance ───
  it('POST /transactions — withdraw should update balance', async () => {
    const txId = randomUUID();
    const res = await request(app.getHttpServer())
      .post('/transactions')
      .send({
        transaction_id: txId,
        user_id: userId,
        amount: '50.00',
        type: 'withdraw',
        timestamp: '2026-02-19T10:01:00Z',
      })
      .expect(201);

    expect(res.body.transaction.type).toBe('withdraw');
    expect(res.body.balance.balance).toBe('200.00');
  });

  // ─── Test 3: Insufficient funds blocks withdraw ───
  it('POST /transactions — insufficient funds returns 409', async () => {
    const txId = randomUUID();
    const res = await request(app.getHttpServer())
      .post('/transactions')
      .send({
        transaction_id: txId,
        user_id: userId,
        amount: '999.00',
        type: 'withdraw',
        timestamp: '2026-02-19T10:02:00Z',
      })
      .expect(409);

    expect(res.body.code).toBe('INSUFFICIENT_FUNDS');
  });

  // ─── Test 4: Idempotency — duplicate returns same result ───
  it('POST /transactions — duplicate transaction_id returns 200', async () => {
    const txId = randomUUID();
    const payload = {
      transaction_id: txId,
      user_id: userId,
      amount: '25.00',
      type: 'deposit' as const,
      timestamp: '2026-02-19T10:03:00Z',
    };

    // First call
    const first = await request(app.getHttpServer())
      .post('/transactions')
      .send(payload)
      .expect(201);

    // Second call with same transaction_id
    const second = await request(app.getHttpServer())
      .post('/transactions')
      .send(payload)
      .expect(200);

    // Same transaction data
    expect(second.body.transaction.transaction_id).toBe(txId);
    // Balance should NOT have been applied twice
    expect(second.body.balance.balance).toBe(first.body.balance.balance);
  });

  // ─── Test 5: Validation errors ───
  it('POST /transactions — invalid amount returns 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/transactions')
      .send({
        transaction_id: randomUUID(),
        user_id: userId,
        amount: '-10',
        type: 'deposit',
        timestamp: '2026-02-19T10:04:00Z',
      })
      .expect(400);

    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('POST /transactions — invalid type returns 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/transactions')
      .send({
        transaction_id: randomUUID(),
        user_id: userId,
        amount: '10.00',
        type: 'transfer',
        timestamp: '2026-02-19T10:05:00Z',
      })
      .expect(400);

    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  // ─── Test 6: GET /transactions pagination ───
  it('GET /transactions — returns paginated results', async () => {
    const res = await request(app.getHttpServer())
      .get('/transactions')
      .query({ user_id: userId, page: 1, size: 10 })
      .expect(200);

    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toBeDefined();
    expect(res.body.meta.page).toBe(1);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  // ─── Test 7: Correlation-id header ───
  it('should echo X-Correlation-Id header', async () => {
    const corrId = randomUUID();
    const res = await request(app.getHttpServer())
      .get('/transactions')
      .query({ user_id: userId })
      .set('X-Correlation-Id', corrId)
      .expect(200);

    expect(res.headers['x-correlation-id']).toBe(corrId);
  });
});

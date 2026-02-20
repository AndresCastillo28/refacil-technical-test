import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { randomUUID } from 'crypto';
import { AppModule } from '../../src/app.module';

describe('Balance (e2e)', () => {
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

  it('GET /balance/:user_id — returns 404 for unknown user', async () => {
    const unknownUserId = randomUUID();
    const res = await request(app.getHttpServer()).get(`/balance/${unknownUserId}`).expect(404);

    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('GET /balance/:user_id — returns correct balance after deposit', async () => {
    const userId = randomUUID();

    // Create a deposit first
    await request(app.getHttpServer())
      .post('/transactions')
      .send({
        transaction_id: randomUUID(),
        user_id: userId,
        amount: '150.75',
        type: 'deposit',
        timestamp: '2026-02-19T11:00:00Z',
      })
      .expect(201);

    // Check balance
    const res = await request(app.getHttpServer()).get(`/balance/${userId}`).expect(200);

    expect(res.body.user_id).toBe(userId);
    expect(res.body.balance).toBe('150.75');
    expect(res.body.updated_at).toBeDefined();
  });
});

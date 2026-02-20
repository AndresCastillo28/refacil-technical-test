import { Test, TestingModule } from '@nestjs/testing';
import { HttpException, HttpStatus } from '@nestjs/common';
import { DataSource, EntityManager, QueryRunner, Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import Decimal from 'decimal.js';

import { TransactionsService } from '../../src/transactions/transactions.service';
import { Transaction } from '../../src/transactions/entities/transaction.entity';
import { User } from '../../src/users/entities/user.entity';
import { AlertsService } from '../../src/alerts/alerts.service';

describe('TransactionsService', () => {
  let service: TransactionsService;
  let mockDataSource: Partial<DataSource>;
  let mockTxRepo: Partial<Repository<Transaction>>;
  let mockUserRepo: Partial<Repository<User>>;
  let mockAlertsService: Partial<AlertsService>;
  let mockQueryRunner: Partial<QueryRunner>;
  let mockManager: Partial<EntityManager>;

  const baseDto = {
    transaction_id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    user_id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    amount: '100.00',
    type: 'deposit' as const,
    timestamp: '2026-02-19T12:34:56Z',
  };

  beforeEach(async () => {
    // Mock EntityManager
    mockManager = {
      createQueryBuilder: jest.fn().mockReturnValue({
        insert: jest.fn().mockReturnThis(),
        into: jest.fn().mockReturnThis(),
        values: jest.fn().mockReturnThis(),
        orIgnore: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
      }),
      findOne: jest.fn().mockResolvedValue({
        user_id: baseDto.user_id,
        balance: new Decimal('500.00'),
        updated_at: new Date(),
      }),
      create: jest.fn().mockImplementation((_entity, data) => ({
        ...data,
        created_at: new Date(),
      })),
      save: jest.fn().mockImplementation((_entity, data) => data),
    };

    // Mock QueryRunner
    mockQueryRunner = {
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockResolvedValue(undefined),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      isTransactionActive: true,
      manager: mockManager as EntityManager,
    };

    mockDataSource = {
      createQueryRunner: jest.fn().mockReturnValue(mockQueryRunner),
    };

    mockTxRepo = {
      findOne: jest.fn().mockResolvedValue(null), // no existing tx (not idempotent)
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
    };

    mockUserRepo = {
      findOne: jest.fn(),
    };

    mockAlertsService = {
      checkFraud: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: getRepositoryToken(Transaction), useValue: mockTxRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: AlertsService, useValue: mockAlertsService },
      ],
    }).compile();

    service = module.get<TransactionsService>(TransactionsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('processTransaction — deposit', () => {
    it('should increase balance on deposit', async () => {
      const { result, isIdempotent } = await service.processTransaction(baseDto);

      expect(isIdempotent).toBe(false);
      expect(result.balance.balance).toBe('600.00');
      expect(result.transaction.type).toBe('deposit');
      expect(result.transaction.amount).toBe('100.00');
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
    });
  });

  describe('processTransaction — withdraw', () => {
    it('should decrease balance on withdraw', async () => {
      const dto = { ...baseDto, type: 'withdraw' as const, amount: '200.00' };
      const { result, isIdempotent } = await service.processTransaction(dto);

      expect(isIdempotent).toBe(false);
      expect(result.balance.balance).toBe('300.00');
      expect(result.transaction.type).toBe('withdraw');
    });

    it('should throw INSUFFICIENT_FUNDS when balance is too low', async () => {
      // User has 500, trying to withdraw 600
      const dto = { ...baseDto, type: 'withdraw' as const, amount: '600.00' };

      try {
        await service.processTransaction(dto);
        fail('Expected HttpException to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getStatus()).toBe(HttpStatus.CONFLICT);
        const response = (error as HttpException).getResponse() as any;
        expect(response.code).toBe('INSUFFICIENT_FUNDS');
      }
    });
  });

  describe('processTransaction — idempotency', () => {
    it('should return existing transaction without re-processing', async () => {
      const existingTx = {
        transaction_id: baseDto.transaction_id,
        user_id: baseDto.user_id,
        amount: new Decimal('100.00'),
        type: 'deposit',
        timestamp: new Date('2026-02-19T12:34:56Z'),
        created_at: new Date(),
      };

      (mockTxRepo.findOne as jest.Mock).mockResolvedValue(existingTx);
      (mockUserRepo.findOne as jest.Mock).mockResolvedValue({
        user_id: baseDto.user_id,
        balance: new Decimal('600.00'),
        updated_at: new Date(),
      });

      const { result, isIdempotent } = await service.processTransaction(baseDto);

      expect(isIdempotent).toBe(true);
      expect(result.transaction.transaction_id).toBe(baseDto.transaction_id);
      expect(result.balance.balance).toBe('600.00');

      // Should NOT have started a DB transaction
      expect(mockQueryRunner.connect).not.toHaveBeenCalled();
    });
  });

  describe('processTransaction — decimal precision', () => {
    it('should handle 0.1 + 0.2 correctly', async () => {
      // User balance is 0.10, depositing 0.20
      (mockManager.findOne as jest.Mock).mockResolvedValue({
        user_id: baseDto.user_id,
        balance: new Decimal('0.10'),
        updated_at: new Date(),
      });

      const dto = { ...baseDto, amount: '0.20' };
      const { result } = await service.processTransaction(dto);

      expect(result.balance.balance).toBe('0.30');
    });
  });

  describe('getTransactions', () => {
    it('should return paginated results', async () => {
      const txs = [
        {
          transaction_id: 'tx1',
          user_id: baseDto.user_id,
          amount: new Decimal('50.00'),
          type: 'deposit',
          timestamp: new Date(),
          created_at: new Date(),
        },
      ];
      (mockTxRepo.findAndCount as jest.Mock).mockResolvedValue([txs, 1]);

      const result = await service.getTransactions(baseDto.user_id, 1, 20);

      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.page).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });
  });
});

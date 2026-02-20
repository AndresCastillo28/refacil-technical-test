import { PostgreSqlContainer } from '@testcontainers/postgresql';

module.exports = async function globalSetup() {
  console.log('\n🐳  Starting PostgreSQL Testcontainer...');

  const container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase('wallet_test')
    .withUsername('test_user')
    .withPassword('test_pass')
    .withExposedPorts(5432)
    .start();

  const host = container.getHost();
  const port = container.getMappedPort(5432);

  // Store connection details in environment variables
  process.env.DB_HOST = host;
  process.env.DB_PORT = String(port);
  process.env.DB_NAME = 'wallet_test';
  process.env.DB_USER = 'test_user';
  process.env.DB_PASSWORD = 'test_pass';
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'warn';
  process.env.FRAUD_HIGH_AMOUNT = '1000';
  process.env.FRAUD_WINDOW_SECONDS = '120';
  process.env.FRAUD_THRESHOLD = '3';

  // Store the container reference for teardown
  (globalThis as any).__POSTGRES_CONTAINER__ = container;

  console.log(`✅  PostgreSQL running at ${host}:${port}`);
};

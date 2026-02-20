module.exports = async function globalTeardown() {
  console.log('\n🐳  Stopping PostgreSQL Testcontainer...');
  const container = (globalThis as any).__POSTGRES_CONTAINER__;
  if (container) {
    await container.stop();
    console.log('✅  PostgreSQL container stopped.');
  }
};

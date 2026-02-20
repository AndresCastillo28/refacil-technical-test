# Transaction Processing Service

A **digital wallet transaction processing microservice** built with NestJS, TypeScript, PostgreSQL, and TypeORM. Handles deposits, withdrawals, balance management with **concurrency safety**, **idempotency**, and **fraud detection**.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [API Endpoints](#api-endpoints)
- [Design Choices](#design-choices)
- [Testing](#testing)
- [Kubernetes Deployment](#kubernetes-deployment)
- [Conceptual Questions](#conceptual-questions)

---

## Architecture Overview

```
┌─────────────┐       ┌──────────────────────┐       ┌─────────────┐
│   Client    │──────▶│  NestJS Application   │──────▶│ PostgreSQL  │
│  (HTTP)     │◀──────│                        │◀──────│             │
└─────────────┘       │  ┌──────────────────┐  │       └─────────────┘
                      │  │ TransactionsModule│  │
                      │  │  - Validation     │  │
                      │  │  - Idempotency    │  │
                      │  │  - Pessimistic    │  │
                      │  │    Locking        │  │
                      │  │  - Balance Update │  │
                      │  └──────────────────┘  │
                      │  ┌──────────────────┐  │
                      │  │  AlertsModule     │  │
                      │  │  - Fraud Detection│  │
                      │  └──────────────────┘  │
                      │  ┌──────────────────┐  │
                      │  │  UsersModule      │  │
                      │  │  - Balance Query  │  │
                      │  └──────────────────┘  │
                      └──────────────────────┘
```

**Key flows:**

1. **POST /transactions** → Validate → Check idempotency → Lock user row (`SELECT ... FOR UPDATE`) → Update balance → Insert transaction → Commit → Fraud check (async)
2. **GET /balance/:user_id** → Query user table → Return balance
3. **GET /transactions** → Paginated query with `ORDER BY timestamp DESC`

---

## Technology Stack

| Component        | Technology                            |
| ---------------- | ------------------------------------- |
| Runtime          | Node.js 20                            |
| Framework        | NestJS 10                             |
| Language         | TypeScript 5.5                        |
| Database         | PostgreSQL 16                         |
| ORM              | TypeORM 0.3                           |
| Money Arithmetic | decimal.js                            |
| Logging          | Pino (nestjs-pino)                    |
| Validation       | class-validator + class-transformer   |
| API Docs         | Swagger / OpenAPI (@nestjs/swagger)   |
| Testing          | Jest + Supertest + Testcontainers     |
| Containerization | Docker (multi-stage) + docker-compose |
| Orchestration    | Kubernetes (manifests provided)       |

---

## Project Structure

```
src/
├── main.ts                              # App bootstrap, Swagger, global pipes
├── app.module.ts                        # Root module
├── config/
│   └── typeorm.config.ts                # TypeORM configuration factory
├── database/
│   ├── data-source.ts                   # Standalone DataSource for CLI
│   └── migrations/
│       └── 1708300000000-InitSchema.ts  # Initial schema migration
├── common/
│   ├── filters/
│   │   └── global-exception.filter.ts   # Consistent error envelope
│   ├── middleware/
│   │   └── correlation-id.middleware.ts  # X-Correlation-Id propagation
│   ├── interceptors/
│   │   └── logging.interceptor.ts       # Request/response logging
│   ├── dto/
│   │   └── error-response.dto.ts        # Error DTO for Swagger
│   └── utils/
│       └── decimal.transformer.ts       # TypeORM Decimal ↔ string transformer
├── users/
│   ├── users.module.ts
│   ├── users.controller.ts              # GET /balance/:user_id
│   ├── users.service.ts                 # Balance queries + user upsert
│   ├── entities/
│   │   └── user.entity.ts
│   └── dto/
│       └── balance-response.dto.ts
├── transactions/
│   ├── transactions.module.ts
│   ├── transactions.controller.ts       # POST /transactions, GET /transactions
│   ├── transactions.service.ts          # Core business logic
│   ├── entities/
│   │   └── transaction.entity.ts
│   └── dto/
│       ├── create-transaction.dto.ts
│       ├── transaction-query.dto.ts
│       └── transaction-response.dto.ts
├── alerts/
│   ├── alerts.module.ts
│   ├── alerts.controller.ts             # GET /alerts?user_id=...
│   ├── alerts.service.ts                # Fraud detection logic
│   ├── entities/
│   │   └── alert.entity.ts
│   └── dto/
│       └── alert-response.dto.ts
└── health/
    ├── health.module.ts
    └── health.controller.ts             # GET /health (K8s probes)

test/
├── jest-e2e.json
├── setup.ts                             # Testcontainers global setup
├── teardown.ts                          # Testcontainers global teardown
├── unit/
│   ├── create-transaction.dto.spec.ts
│   ├── decimal.transformer.spec.ts
│   └── transactions.service.spec.ts
└── integration/
    ├── transactions.e2e-spec.ts
    ├── balance.e2e-spec.ts
    └── concurrency.e2e-spec.ts

k8s/
├── configmap.yaml
├── secret.yaml
├── deployment.yaml
├── service.yaml
└── hpa.yaml
```

---

## Getting Started

### Prerequisites

- **Docker** and **docker-compose** installed
- (Optional for local dev) Node.js 20+ and npm

### Run with docker-compose (recommended)

```bash
# Clone the repository
git clone <repo-url> && cd refacil-technical-test

# Start PostgreSQL + application
docker-compose up --build

# The service starts on http://localhost:3000
# Swagger docs at  http://localhost:3000/docs
# Migrations run automatically on startup
```

### Run locally (without Docker)

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env
# Edit .env to point to your PostgreSQL instance

# Run migrations
npm run migration:run

# Start in development mode
npm run start:dev
```

---

## API Endpoints

### POST /transactions

Process a deposit or withdrawal.

```bash
curl -X POST http://localhost:3000/transactions \
  -H "Content-Type: application/json" \
  -H "X-Correlation-Id: my-trace-123" \
  -d '{
    "transaction_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "user_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "amount": "100.50",
    "type": "deposit",
    "timestamp": "2026-02-19T12:34:56Z"
  }'
```

**Response (201 Created / 200 Idempotent duplicate):**

```json
{
  "transaction": {
    "transaction_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "user_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "amount": "100.50",
    "type": "deposit",
    "timestamp": "2026-02-19T12:34:56.000Z",
    "created_at": "2026-02-19T12:34:56.123Z"
  },
  "balance": {
    "user_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "balance": "100.50",
    "updated_at": "2026-02-19T12:34:56.123Z"
  }
}
```

**Insufficient funds (409 Conflict):**

```json
{
  "code": "INSUFFICIENT_FUNDS",
  "message": "Insufficient funds. Current balance: 50.00, requested: 100.00",
  "details": {
    "current_balance": "50.00",
    "requested_amount": "100.00"
  }
}
```

### GET /transactions?user_id=...&page=1&size=20

Paginated transaction history.

```bash
curl "http://localhost:3000/transactions?user_id=a1b2c3d4-e5f6-7890-abcd-ef1234567890&page=1&size=10"
```

**Response:**

```json
{
  "data": [
    {
      "transaction_id": "...",
      "user_id": "...",
      "amount": "100.50",
      "type": "deposit",
      "timestamp": "2026-02-19T12:34:56.000Z",
      "created_at": "2026-02-19T12:34:56.123Z"
    }
  ],
  "meta": {
    "page": 1,
    "size": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

### GET /balance/:user_id

```bash
curl http://localhost:3000/balance/a1b2c3d4-e5f6-7890-abcd-ef1234567890
```

**Response:**

```json
{
  "user_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "balance": "100.50",
  "updated_at": "2026-02-19T12:34:56.000Z"
}
```

### GET /alerts?user_id=...

```bash
curl "http://localhost:3000/alerts?user_id=a1b2c3d4-e5f6-7890-abcd-ef1234567890"
```

### GET /health

```bash
curl http://localhost:3000/health
```

---

## Design Choices

### 1. Idempotency

The `transaction_id` is the primary key of the `transactions` table and serves as the **natural idempotency key**. Before processing:

1. We query `SELECT * FROM transactions WHERE transaction_id = ?`.
2. If found → return the existing transaction + current balance with HTTP **200** (no work done).
3. If not found → process the transaction normally and return HTTP **201**.

This approach is simpler and more efficient than a separate idempotency-key table because the business identifier (`transaction_id`) is already unique.

### 2. Concurrency Control — Pessimistic Locking

We use **pessimistic write locking** (`SELECT ... FOR UPDATE`) on the user row inside a SERIALIZABLE transaction:

```sql
-- Inside a DB transaction:
INSERT INTO users (user_id, balance) VALUES ($1, 0) ON CONFLICT DO NOTHING;
SELECT * FROM users WHERE user_id = $1 FOR UPDATE;  -- ← blocks concurrent access
-- read balance, compute new balance, update
UPDATE users SET balance = $2 WHERE user_id = $1;
INSERT INTO transactions (...) VALUES (...);
COMMIT;
```

**Why pessimistic over optimistic?**

- **Financial correctness**: Pessimistic locking guarantees that no two concurrent transactions can read the same balance and both succeed. With optimistic locking, one would need to detect version conflicts and retry, which adds complexity and can fail silently.
- **Short-lived locks**: The locked section only holds the lock for the duration of the balance check + update (milliseconds). This minimizes contention.
- **No retry logic**: Optimistic requires application-level retry loops. For money, simpler is safer.

### 3. Decimal Handling

JavaScript `number` uses IEEE 754 floating point, which cannot accurately represent many decimal fractions (e.g., `0.1 + 0.2 !== 0.3`). This is unacceptable for financial calculations.

Our approach:

- **Database**: `NUMERIC(18,2)` — PostgreSQL stores exact decimals.
- **Application**: `decimal.js` library — all arithmetic uses `Decimal` objects.
- **Transport**: Amounts are sent/received as **strings** (`"10.50"`, not `10.5`).
- **TypeORM transformer**: A custom `DecimalTransformer` converts between `string` (DB) and `Decimal` (app) at the entity level.

### 4. Transaction Isolation

We use `SERIALIZABLE` isolation level for the transaction processing flow. Combined with `SELECT ... FOR UPDATE`, this provides the strongest guarantee against concurrent anomalies.

### 5. Structured Logging & Correlation

- **Pino** for structured JSON logging (5× faster than Winston).
- **X-Correlation-Id middleware**: If the client sends the header, we use it; otherwise we generate a UUID. It's echoed back in the response and included in all log entries.
- **Warning-level logs** for: validation errors, insufficient funds attempts, and fraud alerts.

### 6. Fraud Detection

A configurable rule-based system:

- **HIGH_AMOUNT_FREQUENCY**: If a user makes ≥ `FRAUD_THRESHOLD` (default: 3) transactions with amount ≥ `FRAUD_HIGH_AMOUNT` (default: 1000) within `FRAUD_WINDOW_SECONDS` (default: 120), a `FRAUD_ALERT` is logged at WARN level and persisted to the `alerts` table.
- The fraud check runs **asynchronously** after the transaction commits (non-blocking).

---

## Testing

### Unit Tests

```bash
npm test
```

Tests cover:

- DTO validation (valid/invalid payloads, amount precision, type constraints)
- `DecimalTransformer` (to/from conversions, precision safety)
- `TransactionsService` business logic (deposit, withdraw, insufficient funds, idempotency, decimal precision)

### Integration Tests (E2E)

Requires **Docker running** (for Testcontainers):

```bash
npm run test:e2e
```

Tests cover:

1. **Deposit updates balance** — POST deposit → 201, balance increased
2. **Withdraw updates balance** — POST withdraw → 201, balance decreased
3. **Insufficient funds** — POST withdraw beyond balance → 409
4. **Idempotency** — POST same `transaction_id` twice → first 201, second 200, balance not double-applied
5. **Concurrency safety** — Two concurrent withdrawals of 80 from a 100 balance → exactly one succeeds, final balance = 20
6. **Concurrent deposits** — Five concurrent deposits → all succeed, balance correct
7. **Balance query** — GET `/balance/:user_id` returns correct balance
8. **Unknown user 404** — GET balance for unknown user → 404
9. **Correlation-ID propagation** — Header echoed back in response

---

## Kubernetes Deployment

Manifests are in the `k8s/` directory:

```bash
# Apply all manifests
kubectl apply -f k8s/

# Or individually
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/hpa.yaml

# Validate (dry-run)
kubectl apply --dry-run=client -f k8s/
```

> **⚠️ Note:** The `secret.yaml` contains example values only. In production, use [Sealed Secrets](https://sealed-secrets.netlify.app/), [External Secrets Operator](https://external-secrets.io/), or a vault solution.

---

## Conceptual Questions

### 1. How would you handle high transaction spikes to ensure scalability?

**Horizontal scaling + asynchronous processing:**

1. **Horizontal Pod Autoscaling (HPA)**: The service is stateless — scale out behind a load balancer. The included HPA scales from 2 to 10 replicas based on CPU utilization (70% target).

2. **Database connection pooling**: Use PgBouncer as a connection pooler in front of PostgreSQL to handle thousands of concurrent connections without exhausting the DB.

3. **Read replicas**: Route read queries (`GET /balance`, `GET /transactions`) to PostgreSQL read replicas via a read-only DataSource, leaving the primary for writes only.

4. **Asynchronous processing with message queues**: For extreme throughput, decouple the HTTP endpoint from the processing logic:
   - The API accepts the transaction and publishes it to a message queue (Kafka, RabbitMQ).
   - A worker consumer processes transactions sequentially per `user_id` (partitioned by user), eliminating lock contention.
   - The client polls or receives a webhook callback for the result.

5. **Rate limiting**: Implement per-user rate limits (e.g., 100 tx/minute) at the API gateway level to prevent abuse and protect downstream services.

6. **Caching**: Cache frequently-read balances in Redis with short TTL, invalidated on write.

### 2. What strategies would you use to prevent fraud in a digital wallet system?

**Multi-layered fraud prevention:**

1. **Rule-based detection** (implemented in this service):
   - High-amount frequency detection (configurable thresholds).
   - Velocity checks: too many transactions in a short window.
   - Unusual amount patterns (e.g., amounts just below reporting thresholds).

2. **Machine learning models**:
   - Train anomaly detection models on historical transaction data.
   - Features: transaction frequency, amount distribution, time patterns, device/IP fingerprinting, geolocation.
   - Score each transaction in real-time; flag or block high-risk scores.

3. **Device and IP intelligence**:
   - Track device fingerprints and IP addresses per user.
   - Flag transactions from new devices, VPNs, or known-malicious IPs.
   - Require step-up authentication (2FA) for suspicious logins.

4. **Transaction limits**:
   - Daily/weekly/monthly transaction and transfer limits.
   - Graduated limits based on KYC verification level.

5. **Real-time monitoring and alerting**:
   - Stream transactions to a monitoring system (e.g., Apache Flink, Kafka Streams).
   - Real-time dashboards for operations teams.
   - Automated account freezing for confirmed fraud patterns.

6. **Network analysis**:
   - Graph-based analysis to detect money laundering rings.
   - Identify suspicious patterns across connected accounts.

### 3. If transaction processing slows down under high concurrency, how would you improve performance?

**Systematic approach — measure, then optimize:**

1. **Identify the bottleneck** (instrument first):
   - Enable PostgreSQL `pg_stat_statements` to find slow queries.
   - Add APM tracing (OpenTelemetry) to see where time is spent per request.
   - Monitor lock wait times with `pg_stat_activity`.

2. **Reduce lock contention**:
   - Minimize the amount of work done inside the `SELECT ... FOR UPDATE` critical section.
   - Move non-essential work (fraud checks, logging, event publishing) outside the transaction.
   - Consider advisory locks per user_id (`pg_advisory_xact_lock(hash(user_id))`) which are lighter than row locks.

3. **Optimize database**:
   - Ensure proper indexes (already have `idx_tx_user_timestamp`).
   - Increase `shared_buffers`, `effective_cache_size`, and tune `work_mem` for the workload.
   - Use connection pooling (PgBouncer) to reduce connection overhead.
   - Consider table partitioning for the `transactions` table by date range.

4. **Application-level optimizations**:
   - Implement in-memory user-level queuing: serialize transactions per user in the application (using a queue per `user_id` backed by Redis), avoiding DB-level contention entirely.
   - Batch read-only queries (balance checks, history) to read replicas.

5. **Architecture changes for extreme load**:
   - **Event sourcing + CQRS**: Store transactions as events; derive balance from the event log. Write side is append-only (fast). Read side is eventually consistent (separate read model).
   - **Sharding by user_id**: Distribute users across multiple PostgreSQL instances by hash. Each shard handles a subset of users independently.
   - **Distributed locking with Redis**: For a multi-instance deployment, use Redlock for distributed mutex per user_id (though DB-level pessimistic locks across replicas connecting to the same primary already work).

---

## Error Response Format

All errors follow a consistent envelope:

```json
{
  "code": "INSUFFICIENT_FUNDS | VALIDATION_ERROR | NOT_FOUND | INTERNAL_ERROR",
  "message": "Human-readable description",
  "details": { "...additional context..." }
}
```

| Code                 | HTTP Status | Description                        |
| -------------------- | ----------- | ---------------------------------- |
| `VALIDATION_ERROR`   | 400         | Invalid request body               |
| `NOT_FOUND`          | 404         | User or resource not found         |
| `INSUFFICIENT_FUNDS` | 409         | Withdraw exceeds available balance |
| `INTERNAL_ERROR`     | 500         | Unexpected server error            |

---

## License

MIT

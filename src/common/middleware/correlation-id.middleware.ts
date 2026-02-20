import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

/**
 * Middleware that ensures every request has a correlation ID.
 * - If the client sends `X-Correlation-Id`, that value is used.
 * - Otherwise a new UUID v4 is generated.
 * - The correlation ID is attached to req, response headers, and used by Pino.
 */
@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const correlationId = (req.headers['x-correlation-id'] as string) || randomUUID();

    // Make it available on the request object for downstream consumers
    (req as any).correlationId = correlationId;
    // Pino (nestjs-pino) reads req.id for the requestId field
    (req as any).id = correlationId;

    // Echo it back in the response
    res.setHeader('X-Correlation-Id', correlationId);

    next();
  }
}

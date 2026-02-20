import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

/**
 * Logs every incoming request and its response with timing information.
 * Includes correlation-id, user_id and transaction_id when present.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const { method, url, body } = req;
    const correlationId = (req as any).correlationId || 'unknown';
    const start = Date.now();

    const logContext: Record<string, any> = {
      correlationId,
      method,
      url,
    };

    if (body?.user_id) logContext.user_id = body.user_id;
    if (body?.transaction_id) logContext.transaction_id = body.transaction_id;

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - start;
          const res = context.switchToHttp().getResponse();
          this.logger.log({
            ...logContext,
            statusCode: res.statusCode,
            duration: `${duration}ms`,
          });
        },
        error: (err) => {
          const duration = Date.now() - start;
          this.logger.warn({
            ...logContext,
            error: err.message,
            duration: `${duration}ms`,
          });
        },
      }),
    );
  }
}

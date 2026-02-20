import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

export interface ErrorResponseBody {
  code: string;
  message: string;
  details?: Record<string, any>;
}

/**
 * Catches ALL exceptions and maps them to a consistent JSON envelope:
 *   { code, message, details }
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ErrorResponseBody = {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exResponse = exception.getResponse();

      if (typeof exResponse === 'string') {
        body = { code: this.statusToCode(status), message: exResponse };
      } else if (typeof exResponse === 'object') {
        const obj = exResponse as Record<string, any>;
        body = {
          code: obj.code || this.statusToCode(status),
          message: obj.message || exception.message,
          details: obj.details || obj.errors || undefined,
        };

        // class-validator returns message as array
        if (Array.isArray(obj.message)) {
          body.message = 'Validation failed';
          body.code = 'VALIDATION_ERROR';
          body.details = { errors: obj.message };
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(`Unhandled exception: ${exception.message}`, exception.stack);
    }

    // Log warning-level for client errors
    if (status >= 400 && status < 500) {
      this.logger.warn(
        {
          correlationId: (req as any).correlationId,
          path: req.url,
          method: req.method,
          status,
          code: body.code,
        },
        `Client error: ${body.code} - ${body.message}`,
      );
    }

    res.status(status).json(body);
  }

  private statusToCode(status: number): string {
    switch (status) {
      case 400:
        return 'VALIDATION_ERROR';
      case 404:
        return 'NOT_FOUND';
      case 409:
        return 'INSUFFICIENT_FUNDS';
      case 422:
        return 'VALIDATION_ERROR';
      default:
        return 'INTERNAL_ERROR';
    }
  }
}

import {
  ArgumentsHost,
  Catch,
  ConflictException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { QueryFailedError } from 'typeorm';

@Catch()
export class ApiExceptionFilter extends BaseExceptionFilter<unknown> {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {
    super(adapterHost.httpAdapter);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      return super.catch(exception, host);
    }

    if (this.isHttpError(exception) && exception.statusCode < 500) {
      return super.catch(exception, host);
    }

    const cause: unknown =
      exception instanceof QueryFailedError ? exception.driverError : exception;
    if (
      exception instanceof QueryFailedError &&
      cause instanceof Error &&
      'code' in cause
    ) {
      switch (cause.code) {
        case 'ER_DUP_ENTRY':
          return super.catch(new ConflictException('Duplicate entry'), host);
        case 'ER_NO_REFERENCED_ROW_2':
        case 'ER_ROW_IS_REFERENCED_2':
          return super.catch(
            new ConflictException('Foreign key conflict'),
            host,
          );
      }
    }

    const requestId = randomUUID();
    this.logger.error({
      requestId,
      reason: cause instanceof Error ? cause.message : String(cause),
    });

    const { httpAdapter } = this.adapterHost;
    const response = host.switchToHttp().getResponse<unknown>();
    if (!httpAdapter.isHeadersSent(response)) {
      httpAdapter.setHeader(response, 'X-Request-Id', requestId);
    }
    return super.catch(
      new HttpException(
        'Internal server error',
        HttpStatus.INTERNAL_SERVER_ERROR,
      ),
      host,
    );
  }
}

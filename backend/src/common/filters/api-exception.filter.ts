import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import mongoose from 'mongoose';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const status = this.statusFor(exception);
    if (!(exception instanceof HttpException)) {
      this.logger.error(
        'Unhandled request exception',
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    const payload = exception instanceof HttpException ? exception.getResponse() : null;
    const message = exception instanceof mongoose.Error.ValidationError
      ? Object.values(exception.errors).map((error) => error.message)
      : exception instanceof mongoose.Error.CastError
        ? exception.message
        : typeof payload === 'string'
      ? payload
      : payload && typeof payload === 'object' && 'message' in payload
        ? (payload as { message: string | string[] }).message
        : status === HttpStatus.INTERNAL_SERVER_ERROR ? 'Internal server error' : 'Request failed';

    response.status(status).json({
      statusCode: status,
      message,
      error: exception instanceof HttpException ? exception.name : this.errorName(exception, status),
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  private statusFor(exception: unknown) {
    if (exception instanceof HttpException) return exception.getStatus();
    if (exception instanceof mongoose.Error.CastError || exception instanceof mongoose.Error.ValidationError) {
      return HttpStatus.BAD_REQUEST;
    }
    if (exception instanceof mongoose.mongo.MongoServerError && exception.code === 11000) {
      return HttpStatus.CONFLICT;
    }
    if (exception && typeof exception === 'object' && 'code' in exception && exception.code === 'LIMIT_FILE_SIZE') {
      return HttpStatus.PAYLOAD_TOO_LARGE;
    }
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private errorName(exception: unknown, status: number) {
    if (status === HttpStatus.CONFLICT) return 'Conflict';
    if (status === HttpStatus.BAD_REQUEST) return 'BadRequest';
    if (status === HttpStatus.PAYLOAD_TOO_LARGE) return 'PayloadTooLarge';
    return 'InternalServerError';
  }
}

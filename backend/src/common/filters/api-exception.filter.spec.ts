import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
} from '@nestjs/common';
import mongoose from 'mongoose';
import { ApiExceptionFilter } from './api-exception.filter';

function invoke(exception: unknown, url = '/api/test') {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ url }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  new ApiExceptionFilter().catch(exception, host);
  return { status, json };
}

describe('ApiExceptionFilter', () => {
  test.each([
    ['bad request', new BadRequestException('Bad input'), 400, 'Bad input', 'BadRequestException'],
    ['not found', new NotFoundException('Missing'), 404, 'Missing', 'NotFoundException'],
    ['unauthorized', new UnauthorizedException('Login'), 401, 'Login', 'UnauthorizedException'],
    ['forbidden', new ForbiddenException('No access'), 403, 'No access', 'ForbiddenException'],
    ['conflict', new ConflictException('Duplicate'), 409, 'Duplicate', 'ConflictException'],
    ['payload too large', new PayloadTooLargeException('Too big'), 413, 'Too big', 'PayloadTooLargeException'],
    ['custom http', new HttpException('Custom', 418), 418, 'Custom', 'HttpException'],
  ])('%s', (_label, exception, expectedStatus, expectedMessage, expectedError) => {
    const { status, json } = invoke(exception);
    expect(status).toHaveBeenCalledWith(expectedStatus);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: expectedStatus,
      message: expectedMessage,
      error: expectedError,
      path: '/api/test',
    }));
  });

  it('uses the first message from an object response', () => {
    const { json } = invoke(new BadRequestException(['one', 'two']));
    expect(json.mock.calls[0][0].message).toEqual(['one', 'two']);
  });

  it('includes a timestamp', () => {
    const { json } = invoke(new NotFoundException());
    expect(json.mock.calls[0][0].timestamp).toEqual(expect.any(String));
  });

  it('maps mongoose validation errors to 400', () => {
    const error = new mongoose.Error.ValidationError();
    error.addError('name', new mongoose.Error.ValidatorError({ path: 'name', message: 'required' }));
    const { status, json } = invoke(error);
    expect(status).toHaveBeenCalledWith(400);
    expect(json.mock.calls[0][0].error).toBe('BadRequest');
  });

  it('maps mongoose cast errors to 400', () => {
    const error = new mongoose.Error.CastError('ObjectId', 'bad', '_id');
    const { status, json } = invoke(error);
    expect(status).toHaveBeenCalledWith(400);
    expect(json.mock.calls[0][0].message).toBe(error.message);
  });

  it('maps duplicate key errors to 409', () => {
    const duplicate = new mongoose.mongo.MongoServerError({
      message: 'duplicate key',
      code: 11000,
      errmsg: 'duplicate key',
    } as never);
    const { status, json } = invoke(duplicate);
    expect(status).toHaveBeenCalledWith(409);
    expect(json.mock.calls[0][0].error).toBe('Conflict');
  });

  it('maps multer file size errors to 413', () => {
    const { status, json } = invoke({ code: 'LIMIT_FILE_SIZE' });
    expect(status).toHaveBeenCalledWith(413);
    expect(json.mock.calls[0][0].error).toBe('PayloadTooLarge');
  });

  it('maps unknown errors to 500', () => {
    const { status, json } = invoke(new Error('boom'));
    expect(status).toHaveBeenCalledWith(500);
    expect(json.mock.calls[0][0]).toMatchObject({ message: 'Internal server error', error: 'InternalServerError' });
  });

  it('handles string exceptions', () => {
    const { status } = invoke('failure');
    expect(status).toHaveBeenCalledWith(500);
  });

  it('handles null exceptions', () => {
    const { status } = invoke(null);
    expect(status).toHaveBeenCalledWith(500);
  });

  it('uses the request path from the host', () => {
    const { json } = invoke(new NotFoundException(), '/api/custom/path');
    expect(json.mock.calls[0][0].path).toBe('/api/custom/path');
  });
});

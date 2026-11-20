import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Like JwtAuthGuard, but allows anonymous requests. When a valid token is
 * present, the decoded user is attached to the request so @CurrentUser() works.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = any>(error: any, user: TUser, _info: any, _context: ExecutionContext, _status?: any): TUser | undefined {
    if (error || !user) return undefined;
    return user;
  }
}

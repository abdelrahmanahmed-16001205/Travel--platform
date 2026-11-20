import { ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = any>(error: any, user: TUser, _info: any, context: ExecutionContext, _status?: any): TUser {
    if (error || !user) throw error || new UnauthorizedException('Sign in to continue');
    const session = user as TUser & { mustChangePassword?: boolean };
    const request = context.switchToHttp().getRequest<{ method: string; originalUrl?: string; url?: string }>();
    const path = request.originalUrl ?? request.url ?? '';
    const isPasswordChange = path.includes('/auth/change-password') && request.method === 'POST';
    const isLogout = path.includes('/auth/logout') && request.method === 'POST';
    if (session.mustChangePassword && !isPasswordChange && !isLogout) {
      throw new ForbiddenException('Change your temporary password before continuing');
    }
    return user;
  }
}

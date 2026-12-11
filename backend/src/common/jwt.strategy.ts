import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../users/users.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly users: UsersService, config: ConfigService) {
    super({
      // Swagger UI can send the access token as a Bearer header; browsers use the cookie.
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req) => req?.cookies?.access_token ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }
  async validate(payload: { sub: string; role: string }) {
    const user = await this.users.byId(payload.sub);
    if (user.status !== 'active') throw new UnauthorizedException('Account is not active');
    if (user.lastActivityAt && Date.now() - user.lastActivityAt.getTime() > 30 * 60 * 1000) {
      throw new UnauthorizedException('Session expired after 30 minutes of inactivity');
    }
    await this.users.touch(user.id);
    return {
      userId: user.id,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      assignedProviderId: user.assignedProviderId?.toString(),
    };
  }
}

import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOkResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto, ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordWithTokenDto, UpdateProfileDto, VerifyEmailDto,
} from './dto/auth.dto';

type SessionUser = { userId: string; role: string };

const SESSION_RESPONSE = {
  description: 'Session created and cookies set. The tokens are also returned outside production.',
  schema: {
    type: 'object',
    properties: {
      user: { type: 'object' },
      accessToken: { type: 'string', description: 'Outside production. Paste into Authorize.' },
      refreshToken: { type: 'string', description: 'Outside production.' },
    },
  },
} as const;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body() body: RegisterDto) { return this.auth.register(body); }

  @Post('login')
  @HttpCode(200)
  @ApiOkResponse(SESSION_RESPONSE)
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) response: Response) {
    const session = await this.auth.login(body.email, body.password);
    this.setCookies(response, session.accessToken, session.refreshToken);
    return this.sessionBody(session);
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOkResponse(SESSION_RESPONSE)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = request.cookies?.refresh_token as string | undefined;
    if (!token) return this.auth.refresh('');
    const session = await this.auth.refresh(token);
    this.setCookies(response, session.accessToken, session.refreshToken);
    return this.sessionBody(session);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  async logout(@CurrentUser() user: SessionUser, @Res({ passthrough: true }) response: Response) {
    response.clearCookie('access_token', this.cookieOptions());
    response.clearCookie('refresh_token', this.cookieOptions());
    return this.auth.logout(user.userId);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: SessionUser) { return this.auth.me(user.userId); }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  changePassword(@CurrentUser() user: SessionUser, @Body() body: ChangePasswordDto) {
    return this.auth.changePassword(user.userId, body);
  }

  @Patch('change-password')
  @UseGuards(JwtAuthGuard)
  changePasswordPatch(@CurrentUser() user: SessionUser, @Body() body: ChangePasswordDto) {
    return this.auth.changePassword(user.userId, body);
  }

  @Get('verify-email')
  @HttpCode(200)
  verifyEmail(@Query('token') token: string) {
    return this.auth.confirmEmail(token);
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgotPasswordAlias(@Body() body: ForgotPasswordDto) {
    return this.auth.forgotPassword(body.email);
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPasswordAlias(@Body() body: ResetPasswordWithTokenDto) {
    return this.auth.resetPassword(body.token, body.newPassword);
  }

  @Post('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(@CurrentUser() user: SessionUser, @Body() body: UpdateProfileDto) {
    return this.auth.updateProfile(user.userId, body);
  }

  @Post('email/verify/request')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  requestEmailVerification(@CurrentUser() user: SessionUser) {
    return this.auth.requestEmailVerification(user.userId);
  }

  @Post('email/verify/resend')
  @HttpCode(200)
  resendEmailVerification(@Body() body: ForgotPasswordDto) {
    return this.auth.resendVerificationByEmail(body.email);
  }

  @Post('email/verify/confirm')
  @HttpCode(200)
  confirmEmail(@Body() body: VerifyEmailDto) {
    return this.auth.confirmEmail(body.token);
  }

  @Post('password/forgot')
  @HttpCode(200)
  forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.auth.forgotPassword(body.email);
  }

  @Post('password/reset')
  @HttpCode(200)
  resetPassword(@Body() body: ResetPasswordWithTokenDto) {
    return this.auth.resetPassword(body.token, body.newPassword);
  }

  @Delete('account')
  @ApiBody({ schema: { type: 'object', properties: { confirm: { type: 'boolean', example: true } }, required: ['confirm'] } })
  @UseGuards(JwtAuthGuard)
  async deactivateAccount(
    @CurrentUser() user: SessionUser,
    @Body('confirm') confirm: boolean,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.deactivateAccount(user.userId, confirm === true);
    response.clearCookie('access_token', this.cookieOptions());
    response.clearCookie('refresh_token', this.cookieOptions());
    return result;
  }

  /**
   * Cookies stay the primary session, but outside production the same tokens are
   * also returned in the body so Swagger UI can use the Authorize (Bearer) button.
   */
  private sessionBody(session: { user: unknown; accessToken: string; refreshToken: string }) {
    const body = { user: session.user };
    if (process.env.NODE_ENV === 'production') return body;
    return { ...body, accessToken: session.accessToken, refreshToken: session.refreshToken };
  }

  private setCookies(response: Response, accessToken: string, refreshToken: string) {
    const options = this.cookieOptions();
    response.cookie('access_token', accessToken, { ...options, maxAge: 30 * 60 * 1000 });
    response.cookie('refresh_token', refreshToken, { ...options, maxAge: 7 * 24 * 60 * 60 * 1000 });
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/',
    };
  }
}

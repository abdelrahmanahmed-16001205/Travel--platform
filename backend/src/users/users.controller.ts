import {
  Body, Controller, Delete, Get, NotFoundException, Param, Patch, UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateProfileDto } from '../auth/dto/auth.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { UsersService } from './users.service';
import { AuthService } from '../auth/auth.service';

@ApiTags('Users')
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService, private readonly auth: AuthService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Get the signed-in user profile (USER alias)',
    description: 'Alias of GET /api/auth/me. Returns public profile fields only; never the password hash or tokens.',
  })
  async me(@CurrentUser() actor: { userId: string }) {
    return this.users.safeView(await this.users.byId(actor.userId));
  }

  @Get('profile')
  @ApiOperation({ summary: 'Alias of GET /api/users/me' })
  async profile(@CurrentUser() actor: { userId: string }) {
    return this.me(actor);
  }

  @Patch('me')
  @ApiOperation({
    summary: 'Update the signed-in user profile (USER alias)',
    description: 'Alias of POST /api/auth/profile. Accepts name, phone and a three-letter preferred currency.',
  })
  async update(@CurrentUser() actor: { userId: string }, @Body() changes: UpdateProfileDto) {
    return this.users.update(actor.userId, changes);
  }

  @Delete('me')
  async deactivate(@CurrentUser() actor: { userId: string }, @Body('confirm') confirm: boolean) {
    return this.auth.deactivateAccount(actor.userId, confirm === true);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a public user profile by id' })
  async byId(@Param('id') id: string) {
    const user = await this.users.byId(id).catch(() => null);
    if (!user) throw new NotFoundException('Account not found');
    return this.users.safeView(user);
  }
}

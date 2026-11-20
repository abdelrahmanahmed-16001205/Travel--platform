import { Controller, Get, NotFoundException, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { MailService } from './mail.service';

@ApiTags('Administration')
@Controller('admin/mail')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class MailController {
  constructor(private readonly mail: MailService) {}

  @Get()
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'purpose', required: false, example: 'email-verification', description: 'Optional mail purpose filter' })
  list(@Query('page') page = '1', @Query('purpose') purpose?: string) {
    return this.mail.list(page, purpose);
  }

  @Patch(':id/read')
  async markRead(@Param('id') id: string) {
    const message = await this.mail.markRead(id);
    if (!message) throw new NotFoundException('Mail not found');
    return message;
  }
}

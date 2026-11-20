import { BadRequestException, Controller, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { extname, join } from 'path';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

const uploadDirectory = join(process.cwd(), 'uploads');
if (!existsSync(uploadDirectory)) mkdirSync(uploadDirectory, { recursive: true });

@Controller('uploads')
@UseGuards(JwtAuthGuard)
export class UploadsController {
  @Post('image')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_request, file, done) => {
      const allowed = ['image/jpeg', 'image/png'].includes(file.mimetype);
      done(allowed ? null : new BadRequestException('Only JPG and PNG images are allowed'), allowed);
    },
  }))
  upload(@UploadedFile() file: Express.Multer.File, @CurrentUser() _user: { userId: string }) {
    if (!file) throw new BadRequestException('Choose an image to upload');
    const isPng = file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isJpeg = file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
    if (!isPng && !isJpeg) throw new BadRequestException('The file is not a valid JPG or PNG image');
    const fileName = `${randomUUID()}${isPng ? '.png' : '.jpg'}`;
    writeFileSync(join(uploadDirectory, fileName), file.buffer, { flag: 'wx' });
    return { url: `/uploads/${fileName}` };
  }
}

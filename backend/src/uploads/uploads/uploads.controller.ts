import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { InjectConnection } from '@nestjs/mongoose';
import { memoryStorage } from 'multer';
import { randomUUID } from 'crypto';
import mongoose, { Connection } from 'mongoose';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

/**
 * Uploaded images are stored in the database (GridFS), not on the machine that
 * received the upload. Every backend that shares the same database can serve
 * them, which is what makes a picture uploaded on one evaluation laptop appear
 * on the other three.
 */
@Controller('uploads')
export class UploadsController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  private bucket() {
    if (!this.connection.db) throw new Error('Database connection is not ready');
    return new mongoose.mongo.GridFSBucket(this.connection.db, { bucketName: 'uploads' });
  }

  @Post('image')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_request, file, done) => {
      const allowed = ['image/jpeg', 'image/png'].includes(file.mimetype);
      done(allowed ? null : new BadRequestException('Only JPG and PNG images are allowed'), allowed);
    },
  }))
  async upload(@UploadedFile() file: Express.Multer.File, @CurrentUser() _user: { userId: string }) {
    if (!file) throw new BadRequestException('Choose an image to upload');
    const isPng = file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isJpeg = file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
    if (!isPng && !isJpeg) throw new BadRequestException('The file is not a valid JPG or PNG image');
    const fileName = `${randomUUID()}${isPng ? '.png' : '.jpg'}`;
    const bucket = this.bucket();
    const id = await new Promise<mongoose.mongo.ObjectId>((resolve, reject) => {
      const stream = bucket.openUploadStream(fileName, {
        metadata: { contentType: isPng ? 'image/png' : 'image/jpeg' },
      });
      stream.once('error', reject);
      stream.once('finish', () => resolve(stream.id));
      stream.end(file.buffer);
    });
    return { url: `/api/uploads/image/${id.toHexString()}` };
  }

  /** Public: an <img> tag cannot send the session cookie on another host. */
  @Get('image/:id')
  async serve(@Param('id') id: string, @Res() response: Response): Promise<void> {
    if (!/^[a-f0-9]{24}$/i.test(id)) throw new NotFoundException('Image not found');
    const bucket = this.bucket();
    const imageId = new mongoose.mongo.ObjectId(id);
    const [file] = await bucket.find({ _id: imageId }).limit(1).toArray();
    if (!file) throw new NotFoundException('Image not found');
    const metadata = file.metadata as { contentType?: string } | undefined;
    response.setHeader('Content-Type', metadata?.contentType ?? 'application/octet-stream');
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    const download = bucket.openDownloadStream(imageId);
    download.once('error', () => response.destroy());
    download.pipe(response);
  }
}

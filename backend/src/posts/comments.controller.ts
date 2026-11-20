import { BadRequestException, Body, Controller, Delete, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Post } from './post.schema';

@Controller('comments')
@UseGuards(JwtAuthGuard)
export class CommentsController {
  constructor(@InjectModel(Post.name) private readonly posts: Model<Post>) {}

  @Patch(':id')
  async edit(@Param('id') commentId: string, @CurrentUser() user: { userId: string }, @Body('body') body: string) {
    const text = body?.trim();
    if (!text || text.length > 500) throw new BadRequestException('Comments must be between 1 and 500 characters');
    const post = await this.posts.findOneAndUpdate(
      { 'comments._id': commentId, 'comments.userId': user.userId },
      { $set: { 'comments.$.body': text } }, { returnDocument: 'after' },
    );
    if (!post) throw new NotFoundException('Comment not found');
    return post.comments.find((comment) => String((comment as typeof comment & { _id: string })._id) === commentId);
  }

  @Delete(':id')
  async remove(@Param('id') commentId: string, @CurrentUser() user: { userId: string }, @Body('confirm') confirm: boolean) {
    if (confirm !== true) throw new BadRequestException('Confirm the comment deletion to continue');
    const post = await this.posts.findOneAndUpdate(
      { 'comments._id': commentId, 'comments.userId': user.userId },
      { $pull: { comments: { _id: new Types.ObjectId(commentId), userId: user.userId } } }, { returnDocument: 'after' },
    );
    if (!post) throw new NotFoundException('Comment not found');
    return { message: 'Comment deleted' };
  }
}
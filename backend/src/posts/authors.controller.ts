import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Post } from './post.schema';
import { User } from '../users/schemas/user.schema';

@Controller('authors')
export class AuthorsController {
  constructor(
    @InjectModel(Post.name) private readonly posts: Model<Post>,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  @Get(':id')
  async author(@Param('id') id: string, @Query('page') page = '1') {
    const user = await this.users.findById(id).select('name').lean();
    if (!user) throw new NotFoundException('Author not found');
    const pageNo = Math.max(1, Number(page) || 1);
    const filter = { authorId: id, status: 'Published', hidden: false };
    const [items, total] = await Promise.all([
      this.posts.find(filter).populate('authorId', 'name').sort({ createdAt: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.posts.countDocuments(filter),
    ]);
    return { author: user, items, page: pageNo, pageSize: 10, total };
  }
}
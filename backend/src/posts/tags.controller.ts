import { Controller, Get, Param, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Post } from './post.schema';

@Controller('tags')
export class TagsController {
  constructor(@InjectModel(Post.name) private readonly posts: Model<Post>) {}

  @Get(':tag/posts')
  async postsByTag(@Param('tag') tag: string, @Query('page') page = '1') {
    const pageNo = Math.max(1, Number(page) || 1);
    const filter = { tags: tag, status: 'Published', hidden: false };
    const [items, total] = await Promise.all([
      this.posts.find(filter).populate('authorId', 'name').sort({ createdAt: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.posts.countDocuments(filter),
    ]);
    return { items, page: pageNo, pageSize: 10, total };
  }
}
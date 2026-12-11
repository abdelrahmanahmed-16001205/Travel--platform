import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Patch, Post as HttpPost, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { IsArray, IsIn, IsMongoId, IsOptional, IsString, MinLength } from 'class-validator';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { Itinerary } from '../itineraries/itinerary.schema';
import { Post } from './post.schema';
import { User } from '../users/schemas/user.schema';

class PostInput {
  @IsString() @MinLength(1) title: string;
  @IsString() @MinLength(1) body: string;
  @IsOptional() @IsArray() tags?: string[];
  @IsOptional() @IsArray() images?: string[];
  @IsOptional() @IsIn(['Draft', 'Published']) status?: string;
}

class AttachItineraryInput {
  @IsMongoId() itineraryId: string;
}

function escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

@ApiTags('Community posts')
@Controller('posts')
export class PostsController {
  constructor(
    @InjectModel(Post.name) private readonly posts: Model<Post>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Browse published posts (PST-02, PST-08, PST-09)',
    description: 'Filter by `tag`, `authorId`, `hasImages=true`, or free-text `search` across title, tags and author names. Search results are ranked by likes and comments.',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'tag', required: false, example: 'egypt' })
  @ApiQuery({ name: 'authorId', required: false, example: '6afd8842c414c8a0d8d8107e' })
  @ApiQuery({ name: 'hasImages', required: false, example: true })
  @ApiQuery({ name: 'search', required: false, example: 'Cairo' })
  async browse(
    @Query('page') page = '1',
    @Query('tag') tag?: string,
    @Query('search') search?: string,
    @Query('authorId') authorId?: string,
    @Query('hasImages') hasImages?: string,
  ) {
    const pageNo = Math.max(1, Number(page) || 1);
    const filter: Record<string, unknown> = { status: 'Published', hidden: false };
    if (tag) filter.tags = tag;
    if (authorId) filter.authorId = authorId;
    if (hasImages === 'true') filter['images.0'] = { $exists: true };
    if (search?.trim()) {
      const pattern = new RegExp(escapeRegex(search.trim()), 'i');
      const authors = await this.users.find({ name: pattern }).distinct('_id');
      filter.$or = [{ title: pattern }, { tags: pattern }, { authorId: { $in: authors } }];
    }
    const [posts, total] = await Promise.all([
      this.posts.find(filter).select('title body tags images status authorId likes comments createdAt').populate('authorId', 'name').lean(),
      this.posts.countDocuments(filter),
    ]);
    const ranked = posts.map((post) => ({
      id: post._id,
      title: post.title,
      author: post.authorId,
      createdAt: (post as typeof post & { createdAt: Date }).createdAt,
      excerpt: post.body.slice(0, 200),
      tags: post.tags,
      likeCount: post.likes.length,
      commentCount: post.comments.filter((comment) => !comment.hidden).length,
      interactionScore: post.likes.length + post.comments.filter((comment) => !comment.hidden).length,
    }));
    if (search?.trim()) ranked.sort((a, b) => b.interactionScore - a.interactionScore ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    else ranked.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const items = ranked.slice((pageNo - 1) * 10, pageNo * 10);
    return { items, page: pageNo, pageSize: 10, total, message: total ? undefined : 'No posts found' };
  }

  @HttpPost()
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: { userId: string }, @Body() input: PostInput) {
    this.validateTags(input.tags ?? []);
    return this.posts.create({
      ...input,
      tags: this.validateTags(input.tags ?? []),
      images: this.validateImages(input.images ?? []),
      authorId: new Types.ObjectId(user.userId),
    });
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: { userId: string }, @Query('page') page = '1') {
    const pageNo = Math.max(1, Number(page) || 1);
    return this.posts.find({ authorId: user.userId }).sort({ updatedAt: -1 }).skip((pageNo - 1) * 10).limit(10).lean();
  }

  @Get('tags')
  @ApiOperation({ summary: 'List blog tags with post counts (PST-08)' })
  async tags() {
    const posts = await this.posts.find({ status: 'Published', hidden: false }).select('tags').lean();
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  @Get('authors')
  @ApiOperation({ summary: 'List blog authors with post counts (PST-09)' })
  async authors() {
    const posts = await this.posts.find({ status: 'Published', hidden: false }).select('authorId').populate('authorId', 'name').lean();
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const post of posts) {
      const author = post.authorId as unknown as { _id?: unknown; id?: string; name?: string };
      const id = String(author?._id ?? author?.id ?? author);
      counts.set(id, { id, name: author?.name ?? 'Unknown author', count: (counts.get(id)?.count ?? 0) + 1 });
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  @Get('authors/:authorId')
  @ApiOperation({ summary: 'List published posts and public itineraries by one author (PST-09, BLG-12)' })
  async authorPosts(@Param('authorId') authorId: string, @Query('page') page = '1') {
    const pageNo = Math.max(1, Number(page) || 1);
    const filter = { authorId, status: 'Published', hidden: false };
    const [user, items, total, itineraries] = await Promise.all([
      Types.ObjectId.isValid(authorId)
        ? this.users.findById(authorId).select('name createdAt').lean()
        : Promise.resolve(null),
      this.posts.find(filter).populate('authorId', 'name').sort({ createdAt: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.posts.countDocuments(filter),
      Types.ObjectId.isValid(authorId)
        ? this.itineraries.find({ ownerId: authorId, visibility: 'Public', hidden: false })
          .select('title countries startDate days').sort({ updatedAt: -1 }).limit(10).lean()
        : Promise.resolve([]),
    ]);
    const author = user
      ? {
          _id: String((user as { _id?: unknown })._id ?? authorId),
          name: user.name ?? 'Unknown author',
          createdAt: (user as { createdAt?: Date }).createdAt,
        }
      : null;
    return { author, items, itineraries, page: pageNo, pageSize: 10, total };
  }

  @Get('images')
  @ApiOperation({ summary: 'List published posts that include images (PST-07)' })
  async images(@Query('page') page = '1') {
    const pageNo = Math.max(1, Number(page) || 1);
    const filter = { status: 'Published', hidden: false, 'images.0': { $exists: true } };
    const [items, total] = await Promise.all([
      this.posts.find(filter).select('title images tags authorId createdAt')
        .populate('authorId', 'name').sort({ createdAt: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.posts.countDocuments(filter),
    ]);
    return { items, page: pageNo, pageSize: 10, total };
  }

  @HttpPost(':id/images')
  @UseGuards(JwtAuthGuard)
  async addPostImages(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string },
    @Body() body: { images: string[]; append?: boolean },
  ) {
    const post = await this.posts.findOne({ _id: id, authorId: user.userId });
    if (!post) throw new NotFoundException('Post not found');
    const images = this.validateImages(body.images ?? []);
    const next = body.append === false ? images : [...post.images, ...images];
    this.validateImages(next);
    post.images = next;
    await post.save();
    return post.images;
  }

  @Delete(':id/images/:imageId')
  @UseGuards(JwtAuthGuard)
  async removePostImage(
    @Param('id') id: string,
    @Param('imageId') imageId: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the image deletion to continue');
    const post = await this.posts.findOne({ _id: id, authorId: user.userId });
    if (!post) throw new NotFoundException('Post not found');
    let index = Number(imageId);
    if (!Number.isInteger(index) || index < 0 || index >= post.images.length) {
      index = post.images.indexOf(imageId);
    }
    if (index < 0 || index >= post.images.length) throw new NotFoundException('Image not found');
    post.images.splice(index, 1);
    await post.save();
    return post.images;
  }

  @Patch(':id/itinerary')
  @UseGuards(JwtAuthGuard)
  async setPostItinerary(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string },
    @Body() input: { itineraryId?: string | null },
  ) {
    const post = await this.posts.findOne({ _id: id, authorId: user.userId });
    if (!post) throw new NotFoundException('Post not found');
    if (!input.itineraryId) {
      post.itineraries = [];
      await post.save();
      return post.itineraries;
    }
    const itinerary = await this.itineraries.findOne({ _id: input.itineraryId, ownerId: user.userId, visibility: 'Public', hidden: false });
    if (!itinerary) throw new BadRequestException('Attach one of your public itineraries');
    if (!post.itineraries.some((item) => String(item) === input.itineraryId)) {
      post.itineraries.push(new Types.ObjectId(input.itineraryId));
    }
    await post.save();
    return post.itineraries;
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Read one post (PST-01)',
    description: 'Published posts are public. Authors and admins can also read their own drafts; posts hidden by moderation stay private.',
  })
  async getOne(@Param('id') id: string, @CurrentUser() user?: { userId: string; role: string }) {
    if (!Types.ObjectId.isValid(id)) return null;
    const post = await this.posts.findOne({ _id: id })
      .populate('authorId', 'name')
      .populate('comments.userId', 'name status')
      .populate('itineraries', 'title countries startDate visibility days')
      .lean();
    if (!post) return null;
    const authorRef = post.authorId as unknown as { _id?: unknown; id?: string } | string | null;
    const authorId = String(typeof authorRef === 'object' && authorRef ? (authorRef._id ?? authorRef.id ?? '') : (authorRef ?? ''));
    const isOwner = Boolean(user?.userId) && authorId === user?.userId;
    const isAdmin = user?.role === 'admin';
    const visible = post.hidden ? (isAdmin || isOwner) : post.status === 'Published' || isOwner || isAdmin;
    if (!visible) return null;
    return {
      ...post,
      comments: post.comments
        .filter((comment) => {
          if (!comment.hidden) return true;
          if (isAdmin) return true;
          const ref = comment.userId as unknown as { _id?: unknown; id?: string } | string | null;
          const commentAuthorId = String(typeof ref === 'object' && ref ? (ref._id ?? ref.id ?? '') : (ref ?? ''));
          return Boolean(user?.userId) && commentAuthorId === user?.userId;
        })
        .map((comment) => this.decorateCommentAuthor(comment)),
    };
  }

  /** ACC-12: a deactivated author's comments are shown as "Deleted user". */
  private decorateCommentAuthor<T extends { userId?: unknown }>(comment: T): T {
    const person = comment.userId as { name?: string; status?: string } | string | null | undefined;
    if (!person || typeof person !== 'object') return comment;
    return {
      ...comment,
      userId: {
        ...person,
        name: person.status === 'deactivated' ? 'Deleted user' : (person.name ?? 'Traveler'),
      },
    };
  }

  @HttpPost(':id/itineraries')
  @UseGuards(JwtAuthGuard)
  async attachItinerary(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string },
    @Body() input: AttachItineraryInput,
  ) {
    const post = await this.posts.findOne({ _id: id, authorId: user.userId });
    if (!post) throw new NotFoundException('Post not found');
    const itinerary = await this.itineraries.findOne({
      _id: input.itineraryId, ownerId: user.userId, visibility: 'Public', hidden: false,
    });
    if (!itinerary) throw new BadRequestException('Attach one of your public itineraries');
    if (post.itineraries.some((item) => String(item) === input.itineraryId)) {
      throw new ConflictException('This itinerary is already linked to the post');
    }
    post.itineraries.push(new Types.ObjectId(input.itineraryId));
    await post.save();
    return post.itineraries;
  }

  @Delete(':id/itineraries/:itineraryId')
  @UseGuards(JwtAuthGuard)
  async detachItinerary(
    @Param('id') id: string,
    @Param('itineraryId') itineraryId: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm unlinking the itinerary from the post');
    const post = await this.posts.findOneAndUpdate(
      { _id: id, authorId: user.userId, itineraries: itineraryId },
      { $pull: { itineraries: new Types.ObjectId(itineraryId) } },
      { returnDocument: 'after' },
    );
    if (!post) throw new NotFoundException('Linked itinerary not found');
    return post.itineraries;
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async edit(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body() input: Partial<PostInput>) {
    if (input.tags) input.tags = this.validateTags(input.tags);
    if (input.images) input.images = this.validateImages(input.images);
    const post = await this.posts.findOneAndUpdate({ _id: id, authorId: user.userId }, input, { returnDocument: 'after', runValidators: true });
    if (!post) throw new NotFoundException('Post not found');
    return post;
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async remove(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body('confirm') confirm: boolean) {
    if (confirm !== true) throw new BadRequestException('Confirm the post deletion to continue');
    const post = await this.posts.findOneAndDelete({ _id: id, authorId: user.userId });
    if (!post) throw new NotFoundException('Post not found');
    return { message: 'Post deleted' };
  }

  @HttpPost(':id/like')
  @UseGuards(JwtAuthGuard)
  async like(@Param('id') id: string, @CurrentUser() user: { userId: string }) {
    const post = await this.posts.findOneAndUpdate({ _id: id, status: 'Published' }, { $addToSet: { likes: user.userId } }, { returnDocument: 'after' });
    if (!post) throw new NotFoundException('Post not found');
    return { likes: post.likes.length };
  }

  @Delete(':id/like')
  @UseGuards(JwtAuthGuard)
  async unlike(@Param('id') id: string, @CurrentUser() user: { userId: string }) {
    const post = await this.posts.findOneAndUpdate({ _id: id }, { $pull: { likes: user.userId } }, { returnDocument: 'after' });
    if (!post) throw new NotFoundException('Post not found');
    return { likes: post.likes.length };
  }

  @HttpPost(':id/comments')
  @UseGuards(JwtAuthGuard)
  async comment(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string },
    @Body('body') body: string,
    @Body('parentCommentId') parentCommentId?: string,
  ) {
    const text = body?.trim();
    this.validateComment(text);
    let parentId: Types.ObjectId | undefined;
    if (parentCommentId) {
      if (!Types.ObjectId.isValid(parentCommentId)) throw new BadRequestException('Choose a valid comment to reply to');
      const parentPost = await this.posts.findOne({ _id: id, status: 'Published', hidden: false }).select('comments').lean();
      const parent = parentPost?.comments.find((item) =>
        String((item as unknown as { _id: unknown })._id) === parentCommentId && !item.hidden);
      if (!parent) throw new NotFoundException('Comment not found');
      const parentWithId = parent as typeof parent & { _id: Types.ObjectId };
      parentId = new Types.ObjectId(String(parentWithId.parentCommentId ?? parentWithId._id));
    }
    const post = await this.posts.findOneAndUpdate({ _id: id, status: 'Published' }, {
      $push: { comments: { userId: user.userId, body: text, ...(parentId ? { parentCommentId: parentId } : {}) } },
    }, { returnDocument: 'after' });
    if (!post) throw new NotFoundException('Post not found');
    const created = post.comments.at(-1) as unknown as { _id: unknown };
    return this.commentWithAuthor(String(post._id), String(created._id));
  }

  private async commentWithAuthor(postId: string, commentId: string) {
    const post = await this.posts.findById(postId).populate('comments.userId', 'name status').lean();
    const comment = post?.comments.find((item) => String((item as unknown as { _id: unknown })._id) === commentId);
    return comment ? this.decorateCommentAuthor(comment) : null;
  }

  @HttpPost(':id/comments/:commentId/like')
  @UseGuards(JwtAuthGuard)
  async likeComment(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @CurrentUser() user: { userId: string },
  ) {
    const post = await this.posts.findOneAndUpdate(
      { _id: id, status: 'Published', hidden: false, comments: { $elemMatch: { _id: commentId, hidden: { $ne: true } } } },
      { $addToSet: { 'comments.$.likes': new Types.ObjectId(user.userId) } },
      { returnDocument: 'after' },
    );
    if (!post) throw new NotFoundException('Comment not found');
    const comment = post.comments.find((item) =>
      String((item as typeof item & { _id: unknown })._id) === commentId);
    return { likeCount: comment?.likes?.length ?? 0, liked: true };
  }

  @Delete(':id/comments/:commentId/like')
  @UseGuards(JwtAuthGuard)
  async unlikeComment(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @CurrentUser() user: { userId: string },
  ) {
    const post = await this.posts.findOneAndUpdate(
      { _id: id, status: 'Published', hidden: false, comments: { $elemMatch: { _id: commentId, hidden: { $ne: true } } } },
      { $pull: { 'comments.$.likes': new Types.ObjectId(user.userId) } },
      { returnDocument: 'after' },
    );
    if (!post) throw new NotFoundException('Comment not found');
    const comment = post.comments.find((item) =>
      String((item as typeof item & { _id: unknown })._id) === commentId);
    return { likeCount: comment?.likes?.length ?? 0, liked: false };
  }

  @Patch(':id/comments/:commentId')
  @UseGuards(JwtAuthGuard)
  async editComment(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @CurrentUser() user: { userId: string },
    @Body('body') body: string,
  ) {
    const text = body?.trim();
    this.validateComment(text);
    const post = await this.posts.findOneAndUpdate(
      { _id: id, 'comments._id': commentId, 'comments.userId': user.userId },
      { $set: { 'comments.$.body': text } }, { returnDocument: 'after' },
    );
    if (!post) throw new NotFoundException('Comment not found');
    return this.commentWithAuthor(String(post._id), commentId);
  }

  @Delete(':id/comments/:commentId')
  @UseGuards(JwtAuthGuard)
  async deleteComment(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the comment deletion to continue');
    const source = await this.posts.findOne({
      _id: id, comments: { $elemMatch: { _id: commentId, userId: user.userId } },
    }).select('comments').lean();
    const target = source?.comments.find((item) =>
      String((item as unknown as { _id: unknown })._id) === commentId);
    if (!target) throw new NotFoundException('Comment not found');
    const targetWithId = target as typeof target & { _id: Types.ObjectId };
    const removeCriteria = targetWithId.parentCommentId
      ? { _id: targetWithId._id, userId: new Types.ObjectId(user.userId) }
      : { $or: [{ _id: targetWithId._id }, { parentCommentId: targetWithId._id }] };
    const post = await this.posts.findOneAndUpdate(
      { _id: id, comments: { $elemMatch: { _id: commentId, userId: user.userId } } },
      { $pull: { comments: removeCriteria } }, { returnDocument: 'after' },
    );
    if (!post) throw new NotFoundException('Comment not found');
    return { message: 'Comment deleted' };
  }

  private validateTags(tags: string[]) {
    if (tags.length > 5 || tags.some((tag) => typeof tag !== 'string' || tag.trim().length > 30)) {
      throw new BadRequestException('Add up to 5 tags, each no longer than 30 characters');
    }
    return [...new Set(tags.map((tag) => tag.trim()))];
  }

  private validateImages(images: string[]) {
    if (images.length > 5) throw new BadRequestException('A post can have up to 5 images');
    if (images.some((image) => typeof image !== 'string' || !/^(\/uploads\/[A-Za-z0-9._-]+|\/api\/uploads\/image\/[a-f0-9]{24}|https?:\/\/\S+)$/.test(image.trim()))) {
      throw new BadRequestException('Images must be absolute http(s) URLs or an uploaded image path');
    }
    return images.map((image) => image.trim());
  }

  private validateComment(text?: string) {
    if (!text || text.length > 500) throw new BadRequestException('Comments must be between 1 and 500 characters');
  }
}

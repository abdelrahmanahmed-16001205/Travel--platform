import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Itinerary, ItinerarySchema } from '../itineraries/itinerary.schema';
import { Post, PostSchema } from './post.schema';
import { PostsController } from './posts.controller';
import { CommentsController } from './comments.controller';
import { TagsController } from './tags.controller';
import { AuthorsController } from './authors.controller';
import { User, UserSchema } from '../users/schemas/user.schema';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Post.name, schema: PostSchema },
    { name: User.name, schema: UserSchema },
    { name: Itinerary.name, schema: ItinerarySchema },
  ])],
  controllers: [PostsController, CommentsController, TagsController, AuthorsController],
})
export class PostsModule {}

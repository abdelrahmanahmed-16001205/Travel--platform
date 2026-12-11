import { Types } from 'mongoose';
import { PostsController } from './posts.controller';

describe('PostsController comment interactions', () => {
  const postId = '66a000000000000000000001';
  const commentId = '66a000000000000000000002';
  const userId = '66a000000000000000000003';

  const createController = (post: { comments: Array<{ _id: Types.ObjectId; likes: Types.ObjectId[] }> }) => {
    const posts = { findOneAndUpdate: jest.fn().mockResolvedValue(post) };
    const controller = new PostsController(posts as never, {} as never, {} as never);
    return { controller, posts };
  };

  it('adds a comment like idempotently and returns the updated count', async () => {
    const post = { comments: [{ _id: new Types.ObjectId(commentId), likes: [new Types.ObjectId(userId)] }] };
    const { controller, posts } = createController(post);

    await expect(controller.likeComment(postId, commentId, { userId })).resolves.toEqual({ likeCount: 1, liked: true });
    expect(posts.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: postId, status: 'Published', hidden: false }),
      { $addToSet: { 'comments.$.likes': new Types.ObjectId(userId) } },
      { returnDocument: 'after' },
    );
  });

  it('removes the current user from a comment likes array', async () => {
    const post = { comments: [{ _id: new Types.ObjectId(commentId), likes: [] }] };
    const { controller, posts } = createController(post);

    await expect(controller.unlikeComment(postId, commentId, { userId })).resolves.toEqual({ likeCount: 0, liked: false });
    expect(posts.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: postId, status: 'Published', hidden: false }),
      { $pull: { 'comments.$.likes': new Types.ObjectId(userId) } },
      { returnDocument: 'after' },
    );
  });
});

import BlogEditorComplete from '@/components/BlogEditorComplete';

export default async function EditBlogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BlogEditorComplete postId={id} />;
}

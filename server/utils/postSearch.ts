export function matchingPostIds(
  posts: { id: number; title: string; slug: string }[],
  query: string
) {
  const search = query.trim().toLowerCase();
  return posts
    .filter(
      (post) =>
        (post.title || 'Без названия').toLowerCase().includes(search) ||
        post.slug.toLowerCase().includes(search)
    )
    .map((post) => post.id);
}

import { Category } from '$lib/enums/Category.js';
import type { Ride } from '$lib/models/content/Ride.js';

type Metadata = Omit<Ride, 'slug' | 'category'>;

// mdsvex экспортирует frontmatter каждого .svx-файла как `metadata`,
// а Vite сам находит файлы по маске — ни скрипта, ни сгенерированного JSON не нужно.
const rideFiles = import.meta.glob<Metadata>('/src/content/rides/*.svx', {
  eager: true,
  import: 'metadata'
});
const blogFiles = import.meta.glob<Metadata>('/src/content/blog/*.svx', {
  eager: true,
  import: 'metadata'
});

function toPosts(files: Record<string, Metadata>, category: Category): Ride[] {
  return Object.entries(files)
    .map(([path, meta]) => ({
      ...meta,
      slug: path.split('/').pop()!.replace('.svx', ''),
      title: meta.title ?? '',
      date: new Date(meta.date).toISOString().slice(0, 10),
      category
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export const posts: Record<Category, Ride[]> = {
  [Category.RIDES]: toPosts(rideFiles, Category.RIDES),
  [Category.BLOG]: toPosts(blogFiles, Category.BLOG)
};

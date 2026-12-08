import type { Category } from '$lib/enums/Category';
import { content } from '$lib/store/content.svelte';

export const prerender = true;

export const load = async ({ url }) => {
  const [category, slug] = url.pathname.split('/').filter(Boolean);

  content.crumbs = [category as Category | undefined, slug];
};

<script setup lang="ts">
definePageMeta({ validate: (route) => isCategory(route.params.category) });

const { category, slug } = useRoute().params as { category: Category; slug: string };
const { siteUrl } = useRuntimeConfig().public;

const { data: post } = await useFetch(`/api/posts/${category}/${slug}`, {
  key: `post-${category}-${slug}`
});

if (!post.value) {
  throw createError({ statusCode: 404, message: 'Статья не найдена', fatal: true });
}

const crumbs = useBreadcrumbs(() => [
  { label: CATEGORY_NAMES[category], to: `/${category}` },
  { label: post.value!.title }
]);

useSeoMeta({
  description: post.value.description,
  // Как и в прежней версии сайта: в og:title уходит описание отчёта.
  ogTitle: post.value.description,
  ogUrl: `${siteUrl}/${category}/${slug}`,
  ogImage: photoUrl(category, slug, post.value.cover, 'w-1200,f-webp,q-70'),
  ogType: 'article',
  twitterCard: 'summary_large_image'
});
</script>

<template>
  <div v-if="post" class="flex flex-col gap-y-8">
    <GeneralBreadcrumbs :items="crumbs" />

    <PostArticle :post />
  </div>
</template>

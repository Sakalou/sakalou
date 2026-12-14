<script setup lang="ts">
const PREVIEWS = 3;

const previews = (category: Category) =>
  useFetch('/api/posts', { key: `previews-${category}`, query: { category, limit: PREVIEWS } });

const [{ data: rides }, { data: blog }] = await Promise.all([previews('rides'), previews('blog')]);

const sections = computed(
  () =>
    [
      { category: 'rides', posts: rides.value ?? [] },
      { category: 'blog', posts: blog.value ?? [] }
    ] as const
);
</script>

<template>
  <div class="flex flex-col gap-y-8">
    <PageTitle>Дневники велосипедиста</PageTitle>

    <template v-for="{ category, posts } in sections" :key="category">
      <PostPreviewsSection v-if="posts.length" :category :posts />
    </template>
  </div>
</template>

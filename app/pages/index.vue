<script setup lang="ts">
const sections = await Promise.all(
  CATEGORIES.map((category) =>
    useFetch('/api/posts', { key: `previews-${category}`, query: { category, limit: 3 } }).then(
      ({ data, error }) => ({
        category,
        posts: Array.isArray(data.value) ? data.value : [],
        error: error.value
      })
    )
  )
);

const failed = sections.find((section) => section.error);

if (failed?.error && sections.every((section) => section.error)) throwPageError(failed.error);

const first = sections.find((section) => section.posts.length);

useHead({ titleTemplate: null });

usePageSeo({
  path: '/',
  title: 'Сакалоў. Дневники велосипедиста',
  description:
    'Авторские отчёты о велосипедных путешествиях по Беларуси и другим странам. Фотографии, интересные места, GPS-треки и впечатления из поездок.'
});
</script>

<template>
  <div class="flex flex-col gap-y-8">
    <PageTitle>Дневники велосипедиста</PageTitle>

    <template v-for="{ category, posts, error } in sections" :key="category">
      <p v-if="error">
        Не удалось загрузить раздел «<TextLink :to="`/${category}`">{{
          CATEGORY_NAMES[category]
        }}</TextLink
        >». Попробуйте позже.
      </p>
      <PostPreviewsSection
        v-else-if="posts.length"
        :category
        :posts
        :first="category === first?.category"
      />
    </template>
  </div>
</template>

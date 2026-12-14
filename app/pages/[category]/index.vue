<script setup lang="ts">
definePageMeta({ validate: (route) => isCategory(route.params.category) });

const category = useRoute().params.category as Category;
const title = CATEGORY_NAMES[category];

const { data: posts } = await useFetch('/api/posts', {
  key: `posts-${category}`,
  query: { category }
});

const crumbs = useBreadcrumbs([{ label: title }]);
</script>

<template>
  <div class="flex flex-col gap-y-8">
    <GeneralBreadcrumbs :items="crumbs" />

    <section>
      <PageTitle class="mb-5">{{ title }}</PageTitle>

      <PostGrid :posts="posts ?? []" />
    </section>
  </div>
</template>

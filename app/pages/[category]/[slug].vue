<script setup lang="ts">
definePageMeta({ validate: (route) => isCategory(route.params.category) });

const { category, slug } = useRoute().params as { category: Category; slug: string };

// Пока заглушка: когда подключим D1, здесь будет заголовок поста из данных страницы.
const crumbs = useBreadcrumbs(() => [
  { label: CATEGORY_NAMES[category], to: `/${category}` },
  { label: slug }
]);
</script>

<template>
  <div class="flex flex-col gap-y-8">
    <GeneralBreadcrumbs :items="crumbs" />

    <article class="prose">
      <h1>{{ slug }}</h1>
    </article>
  </div>
</template>

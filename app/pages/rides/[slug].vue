<script setup lang="ts">
const { slug } = useRoute().params;

// Пока заглушка: когда подключим D1, здесь будет заголовок поста из данных страницы.
const crumbs = useBreadcrumbs(() => [
  { label: CATEGORY_NAMES.rides, to: '/rides' },
  { label: String(slug) }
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

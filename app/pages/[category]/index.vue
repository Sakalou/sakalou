<script setup lang="ts">
const { category } = useRoute().params;

if (!isCategory(category)) throwPageError({ statusCode: 404 });

const title = CATEGORY_NAMES[category];

const { data: posts, error } = await useFetch('/api/posts', { query: { category } });

if (error.value) throwPageError(error.value);

const crumbs = useBreadcrumbs([{ label: title }]);

const seo = {
  rides: {
    title: 'Велоотчёты — путешествия на велосипеде',
    description:
      'Рассказы о велопоездках по Беларуси и другим странам. Фотографии, треки и впечатления из путешествий.'
  },
  blog: {
    title: 'Блог велосипедиста',
    description: 'Личные заметки о велосипеде, участии в веломарафонах и повседневных поездках.'
  }
};

usePageSeo({ path: `/${category}`, ...seo[category] });
</script>

<template>
  <div class="flex flex-col gap-y-8">
    <GeneralBreadcrumbs :items="crumbs" />

    <section>
      <PageTitle class="mb-5">{{ title }}</PageTitle>
      <PostGrid v-if="posts?.length" :posts />
      <p v-else>В этом разделе пока нет публикаций.</p>
    </section>
  </div>
</template>

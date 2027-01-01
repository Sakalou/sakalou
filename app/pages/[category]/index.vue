<script setup lang="ts">
definePageMeta({
  middleware(to) {
    if (!parsePage(to.query.page)) throwPageError({ statusCode: 404 });
    if (to.query.page === '1')
      return navigateTo(
        { path: to.path, query: { ...to.query, page: undefined } },
        { redirectCode: 301, replace: true }
      );
  }
});

const route = useRoute();
const { category } = route.params;

if (!isCategory(category)) throwPageError({ statusCode: 404 });

const title = CATEGORY_NAMES[category];

const page = computed(() => parsePage(route.query.page) ?? 1);
const { data, error } = await useFetch('/api/posts', {
  key: 'posts-' + category,
  query: { category, page },
  transform: (result) => {
    if (Array.isArray(result)) throw createError({ statusCode: 500 });
    return result;
  }
});

if (error.value) throwPageError(error.value);

watch(error, (value) => {
  if (value) throwPageError(value);
});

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

usePageSeo({
  get path() {
    return `/${category}` + (page.value > 1 ? '?page=' + page.value : '');
  },
  get title() {
    return seo[category].title + (page.value > 1 ? ' — Страница ' + page.value : '');
  },
  description: seo[category].description
});
</script>

<template>
  <div class="flex flex-col gap-y-8">
    <GeneralBreadcrumbs :items="crumbs" />

    <section>
      <PageTitle class="mb-5">{{ title }}</PageTitle>
      <PostGrid
        v-if="data?.items.length"
        :posts="data.items"
        :page="data.pagination.page"
        :total-pages="data.pagination.totalPages"
      />
      <p v-else>В этом разделе пока нет публикаций.</p>
    </section>
  </div>
</template>

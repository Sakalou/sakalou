<script setup lang="ts">
import { getPhotoSrc } from '~/entities/photo';

const { category, slug } = useRoute().params;

if (!isCategory(category) || typeof slug !== 'string' || !slug) {
  throwPageError({ statusCode: 404 });
}

const { data, error } = await useFetch(`/api/posts/${category}/${encodeURIComponent(slug)}`);

if (error.value) throwPageError(error.value);

const post = data.value;

if (!post) throwPageError({ statusCode: 404 });

const crumbs = useBreadcrumbs([
  { label: CATEGORY_NAMES[category], to: `/${category}` },
  { label: post.title }
]);

const cover = post.coverPhotoId ? post.photos[post.coverPhotoId] : undefined;

const image = cover
  ? new URL(getPhotoSrc(cover, 1280), useRequestURL()).href
  : photoUrl(category, slug, post.cover, 'w-1200,f-webp,q-70');

const url = usePageSeo({
  path: `/${category}/${encodeURIComponent(slug)}`,
  title: post.seoTitle ?? post.title,
  description: post.seoDescription ?? post.description,
  socialTitle: post.socialTitle ?? undefined,
  socialDescription: post.socialDescription ?? undefined,
  image,
  article: true
});

// Для отчётов date означает день поездки. Дату первой публикации пока не знаем.
useHead({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: serializeJsonLd({
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        '@id': url + '#article',
        mainEntityOfPage: url,
        headline: post.title,
        description: post.description,
        author: { '@type': 'Person', name: 'Сакалоў' },
        inLanguage: 'ru',
        image: [image]
      })
    }
  ]
});
</script>

<template>
  <div class="@container flex flex-col gap-y-5 sm:gap-y-6">
    <GeneralBreadcrumbs :items="crumbs" />
    <PostArticle :post />
  </div>
</template>

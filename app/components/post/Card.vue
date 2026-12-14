<script setup lang="ts">
const props = defineProps<{ post: PostPreview; priority?: boolean; eager?: boolean }>();

const CARD_WIDTHS = [1440, 1080, 736, 368];

const src = computed(() => photoUrl(props.post.category, props.post.slug, props.post.cover));
const srcset = computed(() =>
  photoSrcset(
    props.post.category,
    props.post.slug,
    props.post.cover,
    CARD_WIDTHS,
    (width) => (width * 3) / 4
  )
);
</script>

<template>
  <NuxtLink :to="`/${post.category}/${post.slug}`" class="relative block dark:text-black">
    <img
      :src
      :srcset
      sizes="(min-width: 600px) 368px, 100vw"
      :alt="post.title"
      :loading="priority || eager ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : undefined"
      decoding="async"
      class="block aspect-4/3 w-full border-b-transparent"
    />

    <span class="absolute bottom-0 left-0 max-w-full p-3 text-base lg:text-lg">
      <span class="block">
        <time :datetime="post.date" class="bg-white/90 px-1 py-0.5 text-sm">
          {{ formatDate(post.date) }}
        </time>
      </span>
      <span class="bg-white/90 box-decoration-clone px-1 py-0.5 font-raleway font-semibold">
        {{ post.title }}
      </span>
    </span>
  </NuxtLink>
</template>

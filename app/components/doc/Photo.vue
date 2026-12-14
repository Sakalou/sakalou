<script setup lang="ts">
const MAX_WIDTH = 1024;
const MAX_HEIGHT = 768;
const WIDTHS = [720, 1024, 1080, 1440];

const props = defineProps<{
  category: Category;
  slug: string;
  file: string;
  alt: string;
  ratio: [number, number];
  latlng?: [number, number];
  caption?: string;
  /** Первое фото страницы: грузим сразу и с высоким приоритетом. */
  eager?: boolean;
}>();

const src = computed(() => photoUrl(props.category, props.slug, props.file));
const minWidth = computed(() =>
  Math.min(Math.ceil((props.ratio[0] * MAX_HEIGHT) / props.ratio[1]), MAX_WIDTH)
);
const srcset = computed(() =>
  photoSrcset(
    props.category,
    props.slug,
    props.file,
    [...new Set([...WIDTHS, minWidth.value * 2])].sort((a, b) => a - b)
  )
);
</script>

<template>
  <figure class="flex flex-col items-center gap-2">
    <img
      :src
      :srcset
      :alt
      :sizes="`(min-width: ${minWidth}px) ${minWidth}px, 100vw`"
      :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : undefined"
      decoding="async"
      :style="{ aspectRatio: `${ratio[0]}/${ratio[1]}` }"
      :data-latlng="latlng"
      class="not-prose max-w-full object-contain"
    />

    <figcaption
      v-if="caption"
      class="not-prose max-w-5xl px-4 text-center text-sm text-neutral-500 dark:text-neutral-400"
    >
      {{ caption }}
    </figcaption>
  </figure>
</template>

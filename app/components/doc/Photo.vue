<script setup lang="ts">
import { Photo } from '~/entities/photo';
import { locatePhoto } from '~/widgets/ride/photos';
import type { ContentPhoto } from '#shared/types/photo';
import type { LegacyPhotoNode } from '#shared/content/doc';

import { slide, useGallery } from '~/entities/photo/gallery';

const props = defineProps<{
  source: ContentPhoto | (LegacyPhotoNode['attrs'] & { category: Category; slug: string });
  caption?: string;
  eager: boolean;
}>();
const openPhoto = useGallery();
const locate = inject(locatePhoto, undefined);
const pin = computed(() => {
  const s = props.source;
  return 'id' in s ? (s.location ? s.id : null) : s.latlng ? s.file : null;
});

// Пересчитываем ограничения высоты в ширину, чтобы sizes и CSS совпадали.
const width = computed(() => {
  const s = props.source;
  const [w, h] = 'ratio' in s ? s.ratio : [s.width, s.height];
  const ratio = w / h;
  const max = Math.min(1024, 768 * ratio, 'ratio' in s ? 1024 : w);
  return w < h ? 'min(' + max + 'px, ' + 90 * ratio + 'svh)' : max + 'px';
});
const sizes = computed(() => 'min(' + width.value + ', 100vw)');
</script>
<template>
  <figure class="flex flex-col items-start gap-2">
    <Photo
      v-if="'id' in source"
      :photo="source"
      :sizes
      :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : undefined"
      class="not-prose max-w-full"
      :style="{ width }"
    />
    <img
      v-else
      :src="photoUrl(source.category, source.slug, source.file)"
      :srcset="
        photoSrcset(source.category, source.slug, source.file, [720, 1024, 1080, 1440, 2048])
      "
      :alt="source.alt"
      :sizes
      :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : undefined"
      decoding="async"
      :style="{ width, aspectRatio: source.ratio.join('/') }"
      class="not-prose max-w-full object-contain"
    />
    <figcaption
      :style="{ width }"
      class="not-prose max-w-full px-4 text-center text-sm text-neutral-500 dark:text-neutral-400"
    >
      {{ caption }}
      <button
        v-if="pin && locate"
        type="button"
        class="inline-flex cursor-pointer items-center justify-center rounded-full p-1.5 align-middle text-sky-700 hover:bg-sky-100 dark:text-sky-400 dark:hover:bg-sky-950"
        title="Показать место съёмки на карте"
        aria-label="Показать место съёмки на карте"
        @click="locate(pin)"
      >
        <SiteIcon name="map-pin" />
      </button>
      <button
        type="button"
        class="inline-flex cursor-pointer items-center justify-center rounded-full p-1.5 align-middle text-sky-700 hover:bg-sky-100 dark:text-sky-400 dark:hover:bg-sky-950"
        title="Увеличить фотографию"
        aria-label="Увеличить фотографию"
        @click="openPhoto([slide(source, caption)])"
      >
        <SiteIcon name="magnifying-glass-plus" />
      </button>
    </figcaption>
  </figure>
</template>

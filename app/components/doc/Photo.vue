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

const frame = useTemplateRef('frame');

const pin = computed(() => {
  const s = props.source;
  return locate && ('id' in s ? s.location : s.latlng);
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
  <figure class="flex flex-col items-start gap-2 [@media(36rem<width<48rem)]:items-center">
    <div
      ref="frame"
      :data-map-photo="pin ? '' : undefined"
      class="photo-frame not-prose relative max-w-full"
      :style="{ width }"
    >
      <Photo
        v-if="'id' in source"
        :photo="source"
        :sizes
        :loading="eager ? 'eager' : 'lazy'"
        :fetchpriority="eager ? 'high' : undefined"
        class="w-full"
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
        :style="{ aspectRatio: source.ratio.join('/') }"
        class="block w-full object-contain"
      />

      <div class="photo-actions absolute right-0 bottom-0 flex bg-black/30 text-white">
        <button
          v-if="pin && locate"
          type="button"
          class="grid size-8 cursor-pointer place-items-center hover:bg-black/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
          title="Показать место съёмки на карте"
          aria-label="Показать место съёмки на карте"
          @click="frame && locate(frame)"
        >
          <SiteIcon name="map-pin" />
        </button>

        <button
          type="button"
          class="grid size-8 cursor-pointer place-items-center hover:bg-black/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
          title="Увеличить фотографию"
          aria-label="Увеличить фотографию"
          @click="openPhoto([slide(source, caption)])"
        >
          <SiteIcon name="magnifying-glass-plus" />
        </button>
      </div>
    </div>

    <figcaption
      v-if="caption?.trim()"
      :style="{ width }"
      class="not-prose max-w-full px-4 text-center text-sm text-neutral-500 dark:text-neutral-400"
    >
      {{ caption }}
    </figcaption>
  </figure>
</template>

<style scoped>
@media (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
  .photo-actions {
    transition: opacity 150ms;
  }
  .photo-frame:not(:hover):not(:focus-within) .photo-actions {
    opacity: 0;
    pointer-events: none;
  }
}
</style>

<script setup lang="ts">
import { Photo } from '~/entities/photo';
import type { PublicPhoto } from '#shared/types/photo';
import type { LegacyPhotoNode } from '#shared/content/doc';

const props = defineProps<{
  source: PublicPhoto | (LegacyPhotoNode['attrs'] & { category: Category; slug: string });
  caption?: string;
  eager: boolean;
}>();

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
  <figure class="flex flex-col items-center gap-2">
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
      v-if="caption"
      class="not-prose max-w-5xl px-4 text-center text-sm text-neutral-500 dark:text-neutral-400"
    >
      {{ caption }}
    </figcaption>
  </figure>
</template>

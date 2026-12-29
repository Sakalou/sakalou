<script setup lang="ts">
import { thumbHashToDataURL } from 'thumbhash';
import type { PublicPhoto } from '#shared/types/photo';
import { getPhotoSrc, getPhotoSrcset } from '../lib/sources';

const props = withDefaults(
  defineProps<{
    photo: PublicPhoto;
    sizes: string;
    loading?: 'lazy' | 'eager';
    fetchpriority?: 'high' | 'low' | 'auto';
    fit?: 'cover' | 'contain';
    alt?: string;
  }>(),
  { loading: 'lazy', fit: 'contain', fetchpriority: undefined, alt: undefined }
);

const img = useTemplateRef('img');

const background = ref<string>();

function clear() {
  background.value = undefined;
}

function preview() {
  clear();
  if (!img.value || img.value.complete) return;
  try {
    const hash = Uint8Array.from(atob(props.photo.thumbhash), (c) => c.charCodeAt(0));
    background.value = 'url(' + thumbHashToDataURL(hash) + ')';
  } catch {
    /* Повреждённое превью не мешает загрузке WebP. */
  }
}

onMounted(preview);

watch(() => props.photo.id, preview, { flush: 'post' });
</script>

<template>
  <span
    class="block bg-center bg-no-repeat"
    :style="{
      backgroundImage: background,
      backgroundSize: fit,
      aspectRatio: fit === 'contain' ? photo.width + '/' + photo.height : undefined
    }"
  >
    <img
      ref="img"
      :src="getPhotoSrc(photo)"
      :srcset="getPhotoSrcset(photo)"
      :sizes
      :alt="alt ?? photo.alt"
      :width="photo.width"
      :height="photo.height"
      :loading
      :fetchpriority
      decoding="async"
      class="block h-full w-full"
      :style="{ objectFit: fit }"
      @load="clear"
      @error="clear"
    />
  </span>
</template>

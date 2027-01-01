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

const backgroundImage = ref<string>();

// В SSR оставляем только компактный хеш в данных фотографии.
onMounted(() => {
  watch(
    () => props.photo.thumbhash,
    (value) => {
      try {
        const hash = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
        backgroundImage.value = `url(${thumbHashToDataURL(hash)})`;
      } catch {
        backgroundImage.value = undefined;
      }
    },
    { immediate: true }
  );
});
</script>

<template>
  <img
    :src="getPhotoSrc(photo)"
    :srcset="getPhotoSrcset(photo)"
    :sizes
    :alt="alt ?? photo.alt"
    :width="photo.width"
    :height="photo.height"
    :loading
    :fetchpriority
    decoding="async"
    class="block h-auto w-full bg-center bg-no-repeat"
    :class="fit === 'cover' ? 'bg-cover object-cover' : 'bg-contain object-contain'"
    :style="{ backgroundImage }"
  />
</template>

<script setup lang="ts">
import type { YoutubeNode } from '#shared/content/doc';

const props = defineProps<YoutubeNode['attrs']>();

// Ограничиваем ширину по высоте, чтобы сохранить пропорции плеера.
const ratio = computed(() => (props.horizontal ? 16 / 9 : 9 / 16));
</script>

<template>
  <figure>
    <iframe
      class="not-prose block w-full max-w-(--player-width) max-md:portrait:max-w-none"
      :style="{ aspectRatio: ratio, '--player-width': `calc(min(768px, 90svh) * ${ratio})` }"
      :title="title.trim() || 'Видео на YouTube'"
      :src="`https://www.youtube.com/embed/${id}`"
      loading="lazy"
      referrerpolicy="strict-origin"
      allowfullscreen
      allow="
        accelerometer;
        autoplay;
        clipboard-write;
        encrypted-media;
        gyroscope;
        picture-in-picture;
        web-share;
      "
    />
  </figure>
</template>

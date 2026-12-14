<script setup lang="ts">
const { horizontal = false } = defineProps<{ id: string; title: string; horizontal?: boolean }>();
</script>

<template>
  <div class="-mx-4">
    <div
      class="mx-auto max-h-[min(--spacing(192),100svh)]"
      :class="horizontal ? 'aspect-video max-w-5xl' : 'aspect-9/16 max-w-full'"
    >
      <iframe
        :title
        class="h-full w-full"
        :src="`https://www.youtube.com/embed/${id}?wmode=opaque`"
        loading="lazy"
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
        :data-link="horizontal ? undefined : `https://www.youtube.com/shorts/${id}`"
        :data-is-shorts="!horizontal"
      />
    </div>
  </div>
</template>

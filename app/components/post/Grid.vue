<script setup lang="ts">
defineProps<{ posts: PostPreview[] }>();
</script>

<template>
  <ul class="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
    <li v-for="(post, index) in posts" :key="post.slug">
      <PostCard
        sizes="(min-width: 1072px) 331px, (min-width: 768px) calc((100vw - 80px) / 3), (min-width: 640px) calc((100vw - 48px) / 2), calc(100vw - 32px)"
        :post
        :priority="!index"
        :eager="index < 3"
      />
    </li>
  </ul>
</template>

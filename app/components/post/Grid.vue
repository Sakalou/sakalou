<script setup lang="ts">
defineProps<{ posts: PostPreview[] }>();
</script>

<template>
  <ul class="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
    <li v-for="(post, index) in posts" :key="post.slug">
      <PostCard :post :priority="index === 0" :eager="index < 3" />
    </li>
  </ul>
</template>

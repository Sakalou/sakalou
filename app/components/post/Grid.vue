<script setup lang="ts">
defineProps<{ posts: PostPreview[] }>();
</script>

<template>
  <ul class="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
    <li v-for="post in posts" :key="post.slug">
      <PostCard :post />
    </li>
  </ul>
</template>

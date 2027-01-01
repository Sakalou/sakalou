<script setup lang="ts" generic="T extends PostCardData">
import type { PostCardData } from './Card.vue';

defineProps<{ posts: T[]; wide?: boolean }>();
</script>

<template>
  <ul
    class="grid gap-4 sm:grid-cols-2"
    :class="wide ? 'lg:grid-cols-3 xl:grid-cols-4' : 'md:grid-cols-3'"
  >
    <li v-for="(post, index) in posts" :key="post.category + '/' + post.slug" class="min-w-0">
      <slot :post :index>
        <PostCard
          sizes="(min-width: 1072px) 331px, (min-width: 768px) calc((100vw - 80px) / 3), (min-width: 640px) calc((100vw - 48px) / 2), calc(100vw - 32px)"
          :post
          :priority="!index"
          :eager="index < 3"
        />
      </slot>
    </li>
  </ul>
</template>

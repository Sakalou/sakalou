<script setup lang="ts">
defineProps<{ category: Category; posts: PostPreview[]; first?: boolean }>();
</script>

<template>
  <section>
    <PageTitle :level="2" class="mb-5">
      <NuxtLink :to="`/${category}`" class="underline underline-offset-6 hover:no-underline">
        {{ CATEGORY_NAMES[category] }}
      </NuxtLink>
    </PageTitle>

    <div class="-mx-4">
      <ul class="flex overflow-x-auto pl-4">
        <li v-for="(post, index) in posts" :key="post.slug" class="w-85 shrink-0 pr-4 lg:w-1/3">
          <PostCard
            sizes="(min-width: 1056px) 331px, (min-width: 1024px) calc((100vw - 64px) / 3), 324px"
            :post
            :priority="first && index === 0"
            :eager="first && index < 3"
          />
        </li>
      </ul>
    </div>
  </section>
</template>

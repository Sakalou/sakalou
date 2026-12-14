<script setup lang="ts">
defineProps<{ category: Category; posts: PostPreview[] }>();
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
        <li v-for="post in posts" :key="post.slug" class="w-85 shrink-0 pr-4 lg:w-1/3">
          <PostCard :post />
        </li>
      </ul>
    </div>
  </section>
</template>

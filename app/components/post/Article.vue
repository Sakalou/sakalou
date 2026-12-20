<script setup lang="ts">
defineProps<{ post: Post }>();
</script>

<template>
  <article
    class="prose-link:cursor-pointer prose-base lg:prose-lg prose-h1:mx-auto prose-h1:max-w-5xl prose-h1:font-raleway prose-h1:text-2xl prose-h1:font-semibold lg:prose-h1:text-4xl prose-h2:mx-auto prose-h2:max-w-3xl prose-h2:font-raleway prose-h2:text-xl prose-h2:font-semibold lg:prose-h2:text-2xl prose-p:mx-auto prose-p:max-w-3xl prose-a:text-sky-600 prose-a:underline prose-a:underline-offset-4 prose-a:visited:text-violet-800 prose-a:hover:no-underline dark:prose-a:visited:text-violet-500 prose-figure:-mx-4 md:prose-figure:mx-0 prose-ol:mx-auto prose-ol:max-w-3xl prose-ol:list-decimal prose-ul:mx-auto prose-ul:max-w-3xl prose-ul:list-disc"
  >
    <h1>{{ post.title }}</h1>

    <div class="my-5 flex gap-4 text-base sm:my-6">
      <time :datetime="post.date" class="block text-neutral-500 dark:text-neutral-400">
        {{ formatDate(post.date) }}
      </time>

      <a v-if="post.trackUrl" :href="post.trackUrl" class="ml-auto" target="_blank" rel="external">
        Трек маршрута
      </a>
    </div>

    <DocRenderer
      :photos="post.photos"
      :doc="post.body"
      :category="post.category"
      :slug="post.slug"
    />
  </article>
</template>

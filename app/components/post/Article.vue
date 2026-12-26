<script setup lang="ts">
import RideMap from '~/widgets/ride/RideMap.vue';
import RideStats from '~/widgets/ride/RideStats.vue';
import { mapPhotos, locatePhoto } from '~/widgets/ride/photos';
const props = defineProps<{ post: Post; previewIds?: string[] }>();
const rideMap = useTemplateRef('rideMap');
const supportsMap = props.post.category === 'rides' || !!props.post.stats;
const pictures = computed(() => (supportsMap ? mapPhotos(props.post) : []));
if (supportsMap) provide(locatePhoto, (key) => rideMap.value?.locate(key));
</script>

<template>
  <article
    class="prose-link:cursor-pointer prose-base lg:prose-lg prose-h1:max-w-5xl prose-h1:font-raleway prose-h1:text-2xl prose-h1:font-semibold lg:prose-h1:text-4xl prose-h2:max-w-3xl prose-h2:font-raleway prose-h2:text-xl prose-h2:font-semibold lg:prose-h2:text-2xl prose-p:max-w-3xl prose-a:text-sky-600 prose-a:underline prose-a:underline-offset-4 prose-a:visited:text-violet-800 prose-a:hover:no-underline dark:prose-a:visited:text-violet-500 prose-figure:-mx-4 md:prose-figure:mx-0 prose-ol:max-w-3xl prose-ol:list-decimal prose-ul:max-w-3xl prose-ul:list-disc"
  >
    <h1 class="mb-0 lg:mb-0">{{ post.title }}</h1>

    <div class="mt-2 mb-4 flex gap-4 text-base sm:mb-5">
      <time :datetime="post.date" class="block text-neutral-500 dark:text-neutral-400">
        {{ formatDate(post.date) }}
      </time>
    </div>

    <RideMap
      v-if="post.stats || pictures.length"
      ref="rideMap"
      :key="post.slug"
      :preview-ids="previewIds"
      :slug="post.slug"
      :category="post.category"
      :has-track="!!post.stats"
      :pictures="pictures"
    />
    <DocRenderer
      :class="{ '[&>:first-child]:mt-0': post.stats }"
      :photos="post.photos"
      :doc="post.body"
      :category="post.category"
      :slug="post.slug"
    />
    <RideStats v-if="post.stats || post.trackLinks.length" :post :preview="!!previewIds" />
  </article>
</template>

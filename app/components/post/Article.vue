<script setup lang="ts">
import RideMap from '~/widgets/ride/RideMap.vue';
import RideStats from '~/widgets/ride/RideStats.vue';
import { mapPhotos, locatePhoto } from '~/widgets/ride/photos';

const props = defineProps<{ post: Post; previewIds?: string[] }>();

const article = useTemplateRef('article');
const rideMap = useTemplateRef('rideMap');

const visible = shallowRef<number[]>([]);

const supportsMap = props.post.category === 'rides' || !!props.post.stats;
const pictures = computed(() => (supportsMap ? mapPhotos(props.post) : []));

if (supportsMap) {
  // Порядок вставок совпадает с mapPhotos, даже когда один снимок встречается дважды.
  const indices = new Map<Element, number>();

  provide(locatePhoto, (frame) => {
    const index = indices.get(frame);
    if (index !== undefined) rideMap.value?.locate(index);
  });

  const inView = new Set<number>();
  let observer: IntersectionObserver | undefined;

  onMounted(() => {
    if (!pictures.value.length) return;

    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const index = indices.get(entry.target);
        if (index === undefined) continue;
        if (entry.isIntersecting) inView.add(index);
        else inView.delete(index);
      }
      visible.value = [...inView].sort((a, b) => a - b);
    });

    article.value?.querySelectorAll('[data-map-photo]').forEach((frame, index) => {
      indices.set(frame, index);
      observer?.observe(frame);
    });
  });

  onBeforeUnmount(() => observer?.disconnect());
}
</script>

<template>
  <article
    ref="article"
    :class="[
      'prose-link:cursor-pointer',
      'prose-base @2xl:prose-lg',
      'prose-h1:font-raleway prose-h1:text-2xl prose-h1:font-semibold',
      '@2xl:prose-h1:text-3xl @4xl:prose-h1:text-4xl',
      'prose-h2:max-w-3xl prose-h2:font-raleway prose-h2:text-xl prose-h2:font-semibold',
      '@2xl:prose-h2:text-2xl',
      'prose-p:max-w-3xl',
      'prose-a:text-sky-600 prose-a:underline prose-a:underline-offset-4',
      'prose-a:visited:text-violet-800 prose-a:hover:no-underline',
      'dark:prose-a:visited:text-violet-500',
      'prose-figure:-mx-4 md:prose-figure:mx-0',
      'prose-ol:max-w-3xl prose-ol:list-decimal',
      'prose-ul:max-w-3xl prose-ul:list-disc'
    ]"
  >
    <h1 class="mb-0 lg:mb-0">{{ post.title }}</h1>

    <div class="mt-2 mb-4 flex gap-4 text-base sm:mb-5">
      <time
        v-if="post.date"
        :datetime="post.date"
        class="block text-neutral-500 dark:text-neutral-400"
      >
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
      :visible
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

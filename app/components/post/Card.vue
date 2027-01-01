<script setup lang="ts">
import { Photo } from '~/entities/photo';

export type PostCardData = Pick<
  PostPreview,
  'category' | 'slug' | 'title' | 'date' | 'coverPhoto'
> & {
  cover?: string;
};

const props = defineProps<{
  post: PostCardData;
  editId?: number;
  published?: boolean;
  priority?: boolean;
  eager?: boolean;
  sizes: string;
}>();

const CARD_WIDTHS = [1440, 1080, 736, 368];

const isAdmin = inject<Readonly<Ref<boolean>>>('admin-session');
const articleUrl = computed(() => `/${props.post.category}/${props.post.slug}`);
const editUrl = computed(() => {
  const { category, slug } = props.post;
  return '/api/admin/edit?' + new URLSearchParams({ category, slug });
});

const src = computed(() => photoUrl(props.post.category, props.post.slug, props.post.cover ?? ''));

const srcset = computed(() =>
  photoSrcset(
    props.post.category,
    props.post.slug,
    props.post.cover ?? '',
    CARD_WIDTHS,
    (width) => (width * 3) / 4
  )
);
</script>

<template>
  <div class="post-card relative">
    <NuxtLink
      :to="editId ? '/admin/new?draft=' + editId : articleUrl"
      class="relative block dark:text-black"
    >
      <Photo
        v-if="post.coverPhoto"
        :photo="post.coverPhoto"
        :sizes
        fit="cover"
        alt=""
        class="aspect-4/3 w-full"
        :loading="priority || eager ? 'eager' : 'lazy'"
        :fetchpriority="priority ? 'high' : undefined"
      />
      <img
        v-else-if="post.cover"
        :src
        :srcset
        :sizes
        alt=""
        :loading="priority || eager ? 'eager' : 'lazy'"
        :fetchpriority="priority ? 'high' : undefined"
        decoding="async"
        class="block aspect-4/3 w-full border-b-transparent"
      />

      <span v-else class="block aspect-4/3 bg-neutral-100 dark:bg-neutral-800" />

      <span class="absolute bottom-0 left-0 max-w-full p-3 text-base lg:text-lg">
        <span v-if="post.date" class="block">
          <time :datetime="post.date" class="bg-white/90 px-1 py-0.5 text-sm">
            {{ formatDate(post.date) }}
          </time>
        </span>

        <span
          class="bg-white/90 box-decoration-clone px-1 py-0.5 font-raleway font-semibold wrap-anywhere"
        >
          {{ post.title }}
        </span>
      </span>
    </NuxtLink>
    <slot />

    <a
      v-if="editId ? published : isAdmin"
      :href="editId ? articleUrl : editUrl"
      class="card-action absolute top-0 right-0 grid size-8 place-items-center bg-black/70 text-white hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-sky-500"
      target="_blank"
      rel="noopener"
      :title="editId ? 'Открыть на сайте' : 'Редактировать'"
      :aria-label="(editId ? 'Открыть на сайте' : 'Редактировать') + ' «' + post.title + '»'"
    >
      <SiteIcon :name="editId ? 'arrow-up-right' : 'pencil'" />
    </a>
  </div>
</template>

<style scoped>
@media (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
  .post-card:not(:hover):not(:focus-within) .card-action {
    opacity: 0;
    pointer-events: none;
  }
}
</style>

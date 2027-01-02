<script setup lang="ts">
import { NuxtLink } from '#components';
import EditorIcon from '~/features/editor/EditorIcon.vue';
import { Photo } from '~/entities/photo';
import { albumPath, type Album } from './albums';

const props = defineProps<{
  albums: Album[];
  parent?: string;
  sort?: string;
  search?: string;
  destination?: string;
}>();
const emit = defineEmits<{ open: [id: string] }>();

const childCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const { parentId } of props.albums) {
    if (parentId) counts.set(parentId, (counts.get(parentId) ?? 0) + 1);
  }
  return counts;
});

const children = computed(() => {
  const term = (props.search ?? '').trim().toLowerCase();
  return props.albums
    .filter(
      (a) =>
        a.id !== props.destination &&
        a.parentId === (props.parent || null) &&
        (props.parent || a.title.toLowerCase().includes(term))
    )
    .sort((a, b) => {
      const title = a.title.localeCompare(b.title, 'ru', { numeric: true });
      if (props.sort === 'title') return title;
      if (props.sort === 'count') return b.count - a.count || title;

      return (props.sort === 'old' ? 1 : -1) * a.createdAt.localeCompare(b.createdAt) || title;
    });
});
</script>

<template>
  <ul v-if="children.length" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
    <li v-for="child in children" :key="child.id" class="min-w-0">
      <component
        :is="destination ? 'button' : NuxtLink"
        v-bind="
          destination
            ? { type: 'button', onClick: () => emit('open', child.id) }
            : { to: albumPath(child.id) }
        "
        class="relative block aspect-4/3 w-full overflow-hidden bg-neutral-100 text-left text-neutral-950 hover:opacity-90 dark:bg-neutral-800"
      >
        <Photo
          v-if="child.cover"
          :photo="child.cover"
          alt=""
          fit="cover"
          class="absolute inset-0 h-full!"
          sizes="(max-width:639px) 95vw, (max-width:1023px) 48vw, (max-width:1279px) 32vw, 340px"
        />
        <EditorIcon
          v-else
          name="Folder"
          class="absolute top-1/3 left-1/2 size-12 -translate-x-1/2 text-neutral-400"
        />
        <span class="absolute bottom-0 left-0 max-w-full p-3 text-base lg:text-lg">
          <span
            class="flex w-fit items-center gap-1 bg-white/90 px-1.5 py-0.5 text-sm tabular-nums"
          >
            <template v-if="childCounts.has(child.id)">
              <EditorIcon name="Album" class="size-4" />
              <span class="sr-only">Вложенных альбомов</span>
              {{ childCounts.get(child.id) }}
              <span aria-hidden="true" class="mx-1 h-3 border-l border-neutral-400" />
            </template>
            <EditorIcon name="Photo" class="size-4" />
            <span class="sr-only">Фотографий</span>
            {{ child.count }}
          </span>
          <span
            class="bg-white/90 box-decoration-clone px-1 py-0.5 font-raleway font-semibold wrap-anywhere"
            >{{ child.title }}</span
          >
        </span>
      </component>
    </li>
  </ul>
  <slot v-else name="empty" />
</template>

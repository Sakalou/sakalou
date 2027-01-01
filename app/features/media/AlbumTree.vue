<script setup lang="ts">
import EditorIcon from '~/features/editor/EditorIcon.vue';
import { albumPath, albumTrail, type Album } from './albums';

const props = defineProps<{ albums: Album[]; active: string }>();
const expanded = ref(new Set<string>());

const branches = computed(() => {
  const rows: { album: Album; depth: number; branch: boolean }[] = [];

  function visit(parent: string | null, depth: number) {
    for (const album of props.albums.filter((a) => a.parentId === parent)) {
      rows.push({ album, depth, branch: props.albums.some((a) => a.parentId === album.id) });
      if (expanded.value.has(album.id)) visit(album.id, depth + 1);
    }
  }

  visit(null, 0);
  return rows;
});

watch(
  () => [props.active, props.albums],
  () => {
    for (const a of albumTrail(props.albums, props.active)) expanded.value.add(a.id);
  },
  { immediate: true }
);

function toggle(id: string) {
  if (expanded.value.has(id)) expanded.value.delete(id);
  else expanded.value.add(id);
}
</script>

<template>
  <div
    v-for="{ album, depth, branch } in branches"
    :key="album.id"
    class="flex items-center hover:bg-neutral-100 dark:hover:bg-neutral-800"
    :class="{ 'bg-neutral-100 font-semibold dark:bg-neutral-800': active === album.id }"
    :style="{ paddingLeft: Math.min(depth, 5) * 14 + 'px' }"
  >
    <button
      v-if="branch"
      class="grid min-h-10 w-8 shrink-0 place-items-center"
      :aria-expanded="expanded.has(album.id)"
      :aria-label="(expanded.has(album.id) ? 'Свернуть ' : 'Развернуть ') + album.title"
      @click="toggle(album.id)"
    >
      <EditorIcon
        name="ChevronRight"
        class="size-4"
        :class="{ 'rotate-90': expanded.has(album.id) }"
      />
    </button>
    <NuxtLink
      :to="albumPath(album.id)"
      class="flex min-w-0 grow items-center gap-2 py-2 pr-2"
      :class="{ 'pl-8': !branch }"
      :title="album.title"
    >
      <EditorIcon name="Folder" class="shrink-0" />
      <span class="line-clamp-2 grow wrap-anywhere">{{ album.title }}</span>
      <span class="muted text-xs">{{ album.count }}</span>
    </NuxtLink>
  </div>
</template>

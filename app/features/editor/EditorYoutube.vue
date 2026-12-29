<script setup lang="ts">
import MediaDragHandle from './MediaDragHandle.vue';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3';
import type { YoutubeNode } from '#shared/content/doc';
import YoutubeDialog from './YoutubeDialog.vue';

const props = defineProps<NodeViewProps>();

const video = computed(() => props.node.attrs as YoutubeNode['attrs']);

const editing = ref(false);
</script>

<template>
  <NodeViewWrapper
    class="not-prose group relative my-5 rounded-lg border border-(--line) p-4 text-sm"
    contenteditable="false"
  >
    <MediaDragHandle
      label="Перетащить видео"
      class="absolute top-0 -left-8 hidden h-9 w-8 items-center justify-center rounded-md text-neutral-500 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-neutral-100 hover:text-neutral-900 sm:flex sm:max-md:-left-5 sm:max-md:w-5 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-white"
    />

    <div class="muted">YouTube · {{ video.horizontal ? '16:9' : '9:16' }}</div>

    <a
      class="text-sky-600 underline dark:text-sky-300"
      :href="`https://youtu.be/${video.id}`"
      target="_blank"
      rel="noreferrer"
      >{{ video.title || video.id }} ↗</a
    >

    <div class="mt-3 flex flex-wrap gap-4">
      <button type="button" @click="editing = true">Изменить видео</button>
      <button type="button" class="text-(--error)" @click="deleteNode">Убрать из текста</button>
    </div>

    <YoutubeDialog v-if="editing" :video @save="updateAttributes" @close="editing = false" />
  </NodeViewWrapper>
</template>

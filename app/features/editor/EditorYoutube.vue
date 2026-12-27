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
    <MediaDragHandle label="Перетащить видео" />
    <div class="muted">YouTube · {{ video.horizontal ? '16:9' : '9:16' }}</div>
    <a
      class="text-emerald-800 underline dark:text-emerald-300"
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

<script setup lang="ts">
import MediaDragHandle from './MediaDragHandle.vue';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3';
import { Photo } from '~/entities/photo';
import type { PhotoMap } from '#shared/types/photo';
const props = defineProps<NodeViewProps>();
const photo = computed(
  () => (props.extension.options.photos as PhotoMap)[props.node.attrs.photoId]
);
</script>
<template>
  <NodeViewWrapper class="not-prose group relative my-5" contenteditable="false">
    <MediaDragHandle label="Перетащить фотографию" />
    <div
      class="max-w-full"
      :style="{
        width: photo ? Math.min(700, (500 * photo.width) / photo.height) + 'px' : undefined
      }"
    >
      <div class="relative">
        <Photo v-if="photo" :photo sizes="(max-width: 760px) 100vw, 700px" />
        <p v-else class="bg-neutral-100 p-2 pr-10 text-sm dark:bg-neutral-700">
          Фотография недоступна
        </p>
        <button
          type="button"
          class="absolute right-0 bottom-0 grid size-8 cursor-pointer place-items-center bg-black/30 text-white hover:bg-black/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
          title="Убрать фотографию из текста"
          aria-label="Убрать фотографию из текста"
          @click="deleteNode"
        >
          <SiteIcon name="trash" />
        </button>
      </div>
      <input
        class="mt-2 block w-full min-w-0 p-1 text-center text-sm"
        placeholder="Подпись к фото"
        aria-label="Подпись к фото"
        :value="node.attrs.caption"
        @input="updateAttributes({ caption: ($event.target as HTMLInputElement).value })"
      />
    </div>
  </NodeViewWrapper>
</template>

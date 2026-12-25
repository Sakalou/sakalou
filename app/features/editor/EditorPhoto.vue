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
  <NodeViewWrapper class="not-prose group relative my-5 text-center" contenteditable="false">
    <MediaDragHandle label="Перетащить фотографию" />
    <Photo
      v-if="photo"
      :photo="photo"
      sizes="(max-width: 760px) 100vw, 700px"
      class="mx-auto max-w-full"
      :style="{ width: Math.min(700, (500 * photo.width) / photo.height) + 'px' }"
    />
    <div class="mt-2 flex items-center gap-2">
      <input
        class="min-w-0 grow p-1 text-center text-sm"
        placeholder="Подпись к фото"
        aria-label="Подпись к фото"
        :value="node.attrs.caption"
        @input="updateAttributes({ caption: ($event.target as HTMLInputElement).value })"
      />
      <button class="text-sm text-red-800" type="button" @click="deleteNode">
        Убрать из текста
      </button>
    </div>
  </NodeViewWrapper>
</template>

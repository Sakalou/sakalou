<script setup lang="ts">
import MediaDragHandle from './MediaDragHandle.vue';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3';
import { Photo } from '~/entities/photo';
import type { PhotoMap } from '#shared/types/photo';

const photoControl = 'z-10 size-8 place-items-center bg-black/30 text-white hover:bg-black/50';

const props = defineProps<NodeViewProps>();

const photo = computed(
  () => (props.extension.options.photos as PhotoMap)[props.node.attrs.photoId]
);
</script>

<template>
  <NodeViewWrapper class="not-prose my-5" contenteditable="false">
    <div
      class="max-w-full"
      :style="{
        width: photo ? Math.min(700, (500 * photo.width) / photo.height) + 'px' : undefined
      }"
    >
      <div class="grid grid-cols-1 [&>*]:col-start-1 [&>*]:row-start-1">
        <Photo v-if="photo" :photo sizes="(max-width: 760px) 100vw, 700px" />
        <p v-else class="bg-neutral-100 px-10 py-2 text-sm dark:bg-neutral-700">
          Фотография недоступна
        </p>

        <MediaDragHandle
          label="Перетащить фотографию"
          :class="photoControl"
          class="hidden place-self-start sm:grid"
        />

        <button
          type="button"
          :class="photoControl"
          class="grid cursor-pointer place-self-end focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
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

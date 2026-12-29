<script setup lang="ts">
import { galleryDialog } from '~/entities/photo/gallery';

defineProps<{ post: Post; trackIds: string[] }>();
const emit = defineEmits<{ close: [] }>();

const dialog = useTemplateRef('dialog');

provide(galleryDialog, dialog);

onMounted(() => dialog.value?.showModal());
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      aria-label="Предпросмотр статьи"
      class="article-preview m-auto h-full max-h-none w-full max-w-[68rem] bg-white text-black backdrop:bg-black/60 sm:max-h-[calc(100dvh-3rem)] dark:bg-neutral-900 dark:text-white"
      @close="emit('close')"
      @click.self="dialog?.close()"
    >
      <div class="h-full overflow-y-auto overscroll-contain px-4 pb-8">
        <div class="@container mx-auto max-w-5xl">
          <div
            class="sticky top-0 z-[1100] mb-6 flex items-center justify-between border-b border-neutral-200 bg-white py-2 dark:border-neutral-700 dark:bg-neutral-900"
          >
            <span class="text-sm text-neutral-600 dark:text-neutral-300">Предпросмотр</span>

            <button
              type="button"
              class="grid size-8 cursor-pointer place-items-center rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
              title="Закрыть предпросмотр (Esc)"
              aria-label="Закрыть предпросмотр"
              autofocus
              @click="dialog?.close()"
            >
              <SiteIcon name="x-mark" />
            </button>
          </div>

          <PostArticle :post :preview-ids="trackIds" />
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<style>
html:has(.article-preview[open]) {
  overflow: hidden;
}
</style>

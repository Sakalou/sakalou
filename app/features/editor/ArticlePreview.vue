<script setup lang="ts">
import { galleryDialog } from '~/entities/photo/gallery';

defineProps<{ post: Post; trackIds: string[] }>();
const emit = defineEmits<{ close: [] }>();

const dialog = useTemplateRef('dialog');

provide(
  galleryDialog,
  computed(() => dialog.value?.element ?? null)
);
</script>

<template>
  <Teleport to="body">
    <UiDialog
      ref="dialog"
      title="Предпросмотр статьи"
      class="h-full max-h-none w-full max-w-[67rem] bg-white text-black sm:max-h-[calc(100dvh-3rem)] dark:bg-neutral-900 dark:text-white"
      @close="emit('close')"
    >
      <div class="@container mx-auto max-w-5xl pt-6 pb-8">
        <PostArticle :post :preview-ids="trackIds" />
      </div>
    </UiDialog>
  </Teleport>
</template>

<style scoped>
dialog {
  scroll-padding-top: 4rem;
}
</style>

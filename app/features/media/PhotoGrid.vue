<script setup lang="ts">
import EditorIcon from '~/features/editor/EditorIcon.vue';
import { Photo } from '~/entities/photo';
import type { PublicPhoto } from '#shared/types/photo';

defineProps<{
  photos: (PublicPhoto & { inDestination?: boolean })[];
  coverId?: string | null;
  page: number;
  totalPages: number;
  trash?: boolean;
  loadingAlbum?: boolean;
  picker?: boolean;
}>();
const selected = defineModel<string[]>({ required: true });
const emit = defineEmits<{
  preview: [index: number];
  details: [photo: PublicPhoto];
  navigate: [page: number];
}>();
</script>

<template>
  <UiPaginatedGrid
    :page="page"
    :total-pages="totalPages"
    label="Страницы фотографий"
    grid-class="grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
    :local="picker"
    @navigate="emit('navigate', $event)"
  >
    <li v-for="(photo, index) in photos" :key="photo.id" class="group relative min-w-0">
      <component
        :is="picker ? 'div' : 'button'"
        class="block w-full text-left"
        :class="{ 'opacity-50': photo.inDestination }"
        v-bind="
          picker
            ? {}
            : {
                'aria-label': photo.alt || 'Посмотреть фотографию без описания',
                disabled: loadingAlbum,
                onClick: () => emit('preview', index)
              }
        "
      >
        <Photo
          :photo="photo"
          sizes="(max-width:600px) 45vw,220px"
          fit="cover"
          class="aspect-4/3 overflow-hidden group-hover:opacity-90"
        />
      </component>

      <button
        v-if="!picker"
        :class="{ 'photo-control': photo.alt.trim() }"
        :title="photo.alt.trim() ? 'Свойства' : 'Добавить описание'"
        class="absolute top-0 right-0 grid size-9 place-items-center bg-black/70 text-white"
        :aria-label="'Свойства ' + (photo.alt || 'фотографии без описания')"
        @click="emit('details', photo)"
      >
        <EditorIcon :name="photo.alt.trim() ? 'InformationCircle' : 'ExclamationTriangle'" />
      </button>
      <span
        v-if="photo.inDestination"
        class="absolute inset-x-0 bottom-0 bg-black/70 p-1 text-center text-xs text-white"
        >Уже в альбоме</span
      >
      <label
        v-else-if="!trash"
        class="absolute top-0 left-0 cursor-pointer p-2"
        :class="
          picker ? 'inset-0 has-checked:bg-sky-600/25' : { 'photo-control': !selected.length }
        "
      >
        <input
          v-model="selected"
          type="checkbox"
          class="size-5 cursor-pointer accent-(--accent)"
          :aria-label="'Выбрать ' + (photo.alt || 'фотографию без описания')"
          :value="photo.id"
          :disabled="selected.length >= 500 && !selected.includes(photo.id)"
        />
      </label>

      <span
        v-if="!photo.inDestination && coverId === photo.id"
        class="pointer-events-none absolute bottom-0 left-0 bg-black/70 px-2 py-1 text-xs text-white"
        >Обложка</span
      >
    </li>
  </UiPaginatedGrid>
</template>

<style scoped>
@media (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
  .group:not(:hover):not(:focus-within) .photo-control {
    opacity: 0;
  }
}
</style>

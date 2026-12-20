<script setup lang="ts">
import { Photo } from '~/entities/photo';
import type { PublicPhoto } from '#shared/types/photo';
import { preparePhoto } from './prepare';
defineProps<{ cover: boolean }>();
const emit = defineEmits<{ pick: [photo: PublicPhoto]; close: [] }>();
const dialog = useTemplateRef('dialog');
const search = ref('');
const items = ref<PublicPhoto[]>([]);
const busy = ref(false);
const error = ref('');
const offset = ref(0);
const more = ref(false);
const files = ref<{ file: File; alt: string; visible: boolean; url: string; done: boolean }[]>([]);
const progress = ref('');
async function load(reset = false) {
  busy.value = true;
  error.value = '';
  try {
    const page = await $fetch('/api/admin/photos', {
      query: { q: search.value, offset: reset ? 0 : offset.value }
    });
    items.value = reset ? page : [...items.value, ...page];
    offset.value = items.value.length;
    more.value = page.length === 24;
  } catch {
    error.value = 'Не удалось загрузить медиатеку. Повторите вход.';
  } finally {
    busy.value = false;
  }
}
function select(e: Event) {
  const input = e.target as HTMLInputElement;
  for (const file of Array.from(input.files ?? []))
    files.value.push({
      file,
      alt: '',
      visible: false,
      url: URL.createObjectURL(file),
      done: false
    });
  input.value = '';
}
function clear() {
  for (const f of files.value) URL.revokeObjectURL(f.url);
  files.value = [];
}
async function upload() {
  busy.value = true;
  error.value = '';
  try {
    for (const [i, item] of files.value.entries()) {
      if (item.done) continue;
      progress.value = i + 1 + ' из ' + files.value.length + ' · ' + item.file.name;
      const body = await preparePhoto(item.file, item.alt, item.visible);
      const photo = await $fetch('/api/admin/photos', {
        method: 'POST',
        headers: { 'X-Editor': 'sakalou' },
        body,
        retry: 0
      });
      if (!photo?.id) throw Error('Повторите вход в редактор.');
      items.value.unshift(photo);
      item.done = true;
    }
    clear();
    search.value = '';
    offset.value = items.value.length;
  } catch (e) {
    const response = (e as { data?: { data?: { message?: string }; message?: string } }).data;
    error.value =
      response?.data?.message ??
      response?.message ??
      (e instanceof Error ? e.message : 'Ошибка загрузки. Повторите попытку.');
  } finally {
    busy.value = false;
    progress.value = '';
  }
}
onMounted(() => {
  dialog.value?.showModal();
  load(true);
});
onBeforeUnmount(clear);
</script>
<template>
  <dialog
    ref="dialog"
    class="m-auto max-h-[90svh] w-[min(94vw,900px)] rounded-2xl bg-white text-inherit backdrop:bg-black/50"
    @cancel.prevent="!busy && emit('close')"
  >
    <div
      class="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-gray-200 bg-white p-5"
    >
      <h2 class="text-xl font-semibold">{{ cover ? 'Выбрать обложку' : 'Вставить фотографию' }}</h2>
      <button aria-label="Закрыть" :disabled="busy" class="px-2 text-2xl" @click="emit('close')">
        ×
      </button>
    </div>
    <div class="space-y-5 p-5">
      <div class="flex flex-wrap gap-3">
        <form class="flex grow gap-2" @submit.prevent="load(true)">
          <label class="field grow"
            ><input
              v-model="search"
              type="search"
              aria-label="Поиск по описанию"
              placeholder="Поиск по описанию" /></label
          ><button class="secondary" :disabled="busy">Найти</button>
        </form>
        <label class="action cursor-pointer"
          >＋ Загрузить фото<input
            class="sr-only"
            type="file"
            multiple
            accept=".heic,.heif,.jpg,.jpeg,.webp,.png,image/heic,image/heif,image/jpeg,image/png,image/webp"
            :disabled="busy"
            @change="select"
        /></label>
      </div>
      <p class="muted">
        HEIF, HEIC, JPEG, PNG, WebP. После загрузки фото доступно по прямой ссылке, даже если статья
        ещё в черновиках.
      </p>
      <section v-if="files.length" class="space-y-4 rounded-xl bg-[#f1f5f2] p-4">
        <div v-for="(item, i) in files" :key="item.url" class="flex items-center gap-3">
          <img
            :src="item.url"
            class="size-16 rounded-lg object-cover"
            alt=""
            @error="($event.target as HTMLImageElement).hidden = true"
          />
          <div class="min-w-0 grow">
            <label class="field"
              ><span class="truncate">{{ item.file.name }} {{ item.done ? '✓' : '' }}</span
              ><input
                v-model="item.alt"
                maxlength="500"
                required
                placeholder="Что изображено на снимке?"
                :disabled="item.done || busy"
            /></label>
            <label class="mt-2 block text-sm"
              ><input v-model="item.visible" type="checkbox" :disabled="item.done || busy" />
              Показывать место съёмки, если есть GPS</label
            >
          </div>
          <button :disabled="busy" aria-label="Убрать из очереди" @click="files.splice(i, 1)">
            ×
          </button>
        </div>
        <button class="action" :disabled="busy || files.some((f) => !f.alt.trim())" @click="upload">
          Добавить в медиатеку
        </button>
        <p aria-live="polite">{{ progress }}</p>
      </section>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          v-for="photo in items"
          :key="photo.id"
          :disabled="busy"
          class="group min-w-0 text-left"
          @click="emit('pick', photo)"
        >
          <Photo
            :photo="photo"
            sizes="195px"
            fit="cover"
            class="aspect-4/3 overflow-hidden rounded-lg group-hover:ring-2 group-hover:ring-emerald-700"
          />
          <span class="mt-1 block truncate text-sm">{{ photo.alt }}</span>
        </button>
      </div>
      <button v-if="more" class="secondary" :disabled="busy" @click="load()">Показать ещё</button>
    </div>
  </dialog>
</template>

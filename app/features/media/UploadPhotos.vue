<script setup lang="ts">
import { preparePhoto } from './prepare';

const busy = defineModel<boolean>('busy', { default: false });
const emit = defineEmits<{ uploaded: [ids: string[]] }>();

const error = ref('');
const files = ref<{ file: File; alt: string; visible: boolean; url: string; done?: string }[]>([]);
const progress = ref('');

function select(e: Event) {
  const input = e.target as HTMLInputElement;
  if (files.value.length + (input.files?.length ?? 0) > 500) {
    error.value = 'Выберите до 500 фотографий за раз.';
    input.value = '';
    return;
  }
  error.value = '';
  for (const file of Array.from(input.files ?? []))
    files.value.push({
      file,
      alt: '',
      visible: false,
      url: URL.createObjectURL(file),
      done: undefined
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

      item.done = photo.id;
    }
    emit(
      'uploaded',
      files.value.flatMap((f) => (f.done ? [f.done] : []))
    );
    clear();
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

function remove(i: number) {
  const item = files.value[i];
  if (item) URL.revokeObjectURL(item.url);
  files.value.splice(i, 1);
}

onBeforeUnmount(clear);
</script>

<template>
  <div class="space-y-3">
    <label class="action cursor-pointer"
      >＋ Загрузить фото<input
        class="sr-only"
        type="file"
        multiple
        accept=".heic,.heif,.jpg,.jpeg,.webp,.png,image/heic,image/heif,image/jpeg,image/png,image/webp"
        :disabled="busy"
        @change="select"
    /></label>

    <p class="muted">
      HEIF, HEIC, JPEG, PNG, WebP. После загрузки фото доступно по прямой ссылке, даже если статья
      ещё в черновиках.
    </p>

    <section v-if="files.length" class="space-y-4 bg-neutral-100 p-4 dark:bg-neutral-800">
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
              :disabled="!!item.done || busy"
          /></label>

          <label class="mt-2 block text-sm"
            ><input v-model="item.visible" type="checkbox" :disabled="!!item.done || busy" />
            Показывать место съёмки, если есть GPS</label
          >
        </div>

        <button type="button" :disabled="busy" aria-label="Убрать из очереди" @click="remove(i)">
          ×
        </button>
      </div>

      <button
        type="button"
        class="action"
        :disabled="busy || files.some((f) => !f.alt.trim())"
        @click="upload"
      >
        Добавить в медиатеку
      </button>

      <p aria-live="polite">{{ progress }}</p>
    </section>

    <p v-if="error" role="alert" class="error">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { Photo } from '~/entities/photo';
import { broadcastPhotoAlt } from './photoAlt';
import EditorIcon from '~/features/editor/EditorIcon.vue';
import { albumPhotos, mediaError, type Album } from './albums';

type Picture = Awaited<ReturnType<typeof albumPhotos>>[number] & { number: number };

const props = defineProps<{ album: Album }>();
const emit = defineEmits<{ close: [changed: boolean] }>();
const dialog = useTemplateRef('dialog');
const field = useTemplateRef('field');
const strip = useTemplateRef('strip');
const controller = new AbortController();

const photos = ref<Picture[]>([]);
const current = ref<Picture>();
const missingOnly = ref(false);
const loading = ref(true);
const loadingError = ref(false);
const transitioning = ref(false);
const changed = ref(false);

const missing = computed(() => photos.value.filter((p) => !p.alt.trim()));
// Не убираем текущий снимок при автосохранении, пока автор продолжает печатать.
const queue = computed(() =>
  missingOnly.value
    ? photos.value.filter((p) => p.id === current.value?.id || !p.alt.trim())
    : photos.value
);
const index = computed(() => queue.value.findIndex((p) => p.id === current.value?.id));
const remaining = computed(() => missing.value.length);

const alt = ref('');
const visible = ref(false);
const saving = ref(false);
const saved = ref(false);
const error = ref('');
const conflict = ref(false);
const dirty = computed(
  () =>
    !!current.value &&
    (alt.value.trim() !== current.value.alt || visible.value !== current.value.visible)
);
const nextLabel = computed(() => {
  if (index.value === queue.value.length - 1 && (!missingOnly.value || queue.value.length === 1)) {
    return alt.value.trim() ? 'Готово' : 'Завершить';
  }
  return alt.value.trim() ? 'Далее' : 'Пропустить';
});

let pending: Promise<boolean> | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

async function load() {
  loading.value = true;
  loadingError.value = false;
  try {
    const items = await albumPhotos(props.album.id, '', controller.signal);
    photos.value = items.map((item, i) => ({ ...item, number: i + 1 }));
    missingOnly.value = remaining.value > 0;
    loading.value = false;
    select(queue.value[0]);
  } catch {
    loadingError.value = true;
    loading.value = false;
  }
}

function select(photo?: Picture) {
  current.value = photo;
  alt.value = photo?.alt ?? '';
  visible.value = !!photo?.visible;
  saved.value = false;
  error.value = '';
  conflict.value = false;
  nextTick(() => {
    field.value?.focus({ preventScroll: true });
    field.value?.select();
    strip.value
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}

function toggleLocation(event: Event) {
  const box = event.target as HTMLInputElement;
  if (
    box.checked &&
    !confirm('Разрешить показ координат во всех статьях, где включён показ мест съёмки?')
  ) {
    box.checked = false;
    return;
  }
  visible.value = box.checked;
}

async function write() {
  saving.value = true;
  error.value = '';
  try {
    // Ввод продолжается во время PATCH. Следующая запись использует уже новую ревизию.
    while (current.value && dirty.value) {
      const photo = current.value;
      const action = { type: 'edit', alt: alt.value.trim(), visible: visible.value };
      if (!action.alt && photo.alt) {
        error.value =
          'Введите описание или верните сохранённый текст. Удалить описание можно в свойствах снимка.';
        return false;
      }
      const result = await $fetch(`/api/admin/photos/${photo.id}`, {
        method: 'PATCH',
        headers: { 'X-Editor': 'sakalou' },
        retry: 0,
        timeout: 20000,
        body: { revision: photo.revision, action }
      });
      if (result?.id !== photo.id || !Number.isInteger(result.revision)) throw Error();
      if (photo.alt !== action.alt) broadcastPhotoAlt({ ...result, alt: action.alt });
      photo.alt = action.alt;
      photo.visible = action.visible;
      photo.revision = result.revision;
      saved.value = changed.value = true;
    }
    return true;
  } catch (e) {
    conflict.value = (e as { statusCode?: number }).statusCode === 409;
    error.value = conflict.value
      ? 'Снимок изменён в другой вкладке. Скопируйте свой текст и перечитайте данные.'
      : mediaError(e);
    return false;
  } finally {
    saving.value = false;
  }
}

function flush() {
  clearTimeout(timer);
  if (pending) return pending;
  if (conflict.value) return Promise.resolve(false);
  if (!dirty.value) return Promise.resolve(true);
  pending = write().finally(() => {
    pending = undefined;
  });
  return pending;
}

watch([alt, visible], () => {
  clearTimeout(timer);
  if (conflict.value) return;
  error.value = '';
  if (dirty.value && !transitioning.value && !saving.value)
    timer = setTimeout(() => void flush(), 1000);
});

async function navigate(action: () => void) {
  if (transitioning.value) return;
  transitioning.value = true;
  try {
    if (await flush()) action();
  } finally {
    transitioning.value = false;
  }
}

function next() {
  if (!current.value) return;
  void navigate(() => {
    const nextPhoto = queue.value[index.value + 1];
    if (nextPhoto) select(nextPhoto);
    else if (missingOnly.value && missing.value[0]?.id !== current.value?.id)
      select(missing.value[0]);
    else close();
  });
}

function enter(event: KeyboardEvent) {
  if (event.isComposing || event.shiftKey) return;
  event.preventDefault();
  if (!event.repeat) next();
}

function filter(onlyMissing: boolean) {
  void navigate(() => {
    missingOnly.value = onlyMissing;
    select(onlyMissing ? missing.value[0] : (current.value ?? photos.value[0]));
  });
}

async function reset() {
  const photo = current.value;
  if (!photo || !confirm('Отменить несохранённые изменения этого снимка?')) return;
  if (!conflict.value) return select(photo);
  transitioning.value = true;
  try {
    const data = await $fetch(`/api/admin/photos/${photo.id}`);
    if (!data?.id || data.deletedAt) throw Error();
    Object.assign(photo, {
      alt: data.alt,
      visible: data.hasLocation && data.visible,
      revision: data.revision,
      hasLocation: data.hasLocation
    });
    changed.value = true;
    select(photo);
  } catch {
    error.value = 'Не удалось перечитать снимок. Скопируйте изменения перед выходом.';
  } finally {
    transitioning.value = false;
  }
}

function close() {
  dialog.value?.close();
  emit('close', changed.value);
}

function requestClose() {
  if (transitioning.value) return;
  if (error.value && !saving.value) {
    if (confirm('Закрыть без сохранения последних изменений?')) close();
    return;
  }
  void navigate(close);
}

function warn(event: BeforeUnloadEvent) {
  if (!saving.value && !dirty.value) return;
  event.preventDefault();
  event.returnValue = true;
}

onBeforeRouteLeave(() => flush());
onBeforeRouteUpdate(async () => {
  if (!(await flush())) return false;
  close();
});

onMounted(() => {
  dialog.value?.showModal();
  window.addEventListener('beforeunload', warn);
  void load();
});

onBeforeUnmount(() => {
  clearTimeout(timer);
  controller.abort();
  window.removeEventListener('beforeunload', warn);
  dialog.value?.close();
});
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="descriptions-title"
    class="m-auto h-dvh max-h-dvh w-full max-w-[1440px] overscroll-contain backdrop:bg-black/50 lg:h-[calc(100dvh-48px)] lg:w-[calc(100%-48px)]"
    @cancel.prevent="requestClose"
  >
    <div class="flex min-h-full flex-col gap-4 p-4 lg:h-full lg:gap-6 lg:p-6">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0 flex-1">
          <h2 id="descriptions-title" class="font-raleway text-2xl font-bold">
            Описания фотографий
          </h2>
          <p class="muted truncate">{{ album.title }}</p>
        </div>
        <div v-if="photos.length" class="order-last flex gap-4 text-sm lg:order-none lg:mr-5">
          <button
            v-for="only in [false, true]"
            :key="String(only)"
            :aria-pressed="only === missingOnly"
            :disabled="transitioning || (only && !remaining)"
            class="border-b-2 py-2 font-medium"
            :class="
              only === missingOnly
                ? 'border-(--accent) text-(--accent)'
                : 'border-transparent text-(--muted)'
            "
            @click="filter(only)"
          >
            {{ only ? 'Без описания' : 'Все' }} · {{ only ? remaining : photos.length }}
          </button>
        </div>
        <button class="secondary" :disabled="transitioning" @click="requestClose">Закрыть</button>
      </header>

      <p v-if="loading" role="status">Загружаю фотографии…</p>
      <p v-else-if="loadingError" role="alert" class="error">
        Не удалось загрузить альбом. <button class="underline" @click="load">Повторить</button>
      </p>
      <div v-else-if="!current" class="m-auto text-center">
        <p class="mb-4 text-xl font-semibold">
          {{ photos.length ? 'Все фотографии описаны' : 'В альбоме нет фотографий' }}
        </p>
        <button class="action" @click="close">Вернуться в альбом</button>
      </div>

      <template v-else>
        <div
          class="grid min-h-0 flex-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[minmax(0,1fr)] lg:gap-6"
        >
          <div
            class="flex h-[38svh] min-w-0 items-center justify-center bg-neutral-100 lg:h-full dark:bg-neutral-950"
          >
            <Photo
              :key="current.id"
              :photo="current"
              sizes="(min-width:1440px) 980px, (min-width:1024px) 68vw, 100vw"
              class="h-full! object-contain"
              loading="eager"
            />
          </div>
          <div class="flex flex-col gap-4 lg:overflow-y-auto lg:p-1.5">
            <p class="text-sm font-medium" aria-live="polite">
              Фото {{ current.number }} из {{ photos.length }} · Осталось
              {{ remaining }}
            </p>
            <label class="field">
              <span class="flex justify-between"
                >Описание фотографии (alt) <small>{{ alt.length }} / 500</small></span
              >
              <textarea
                ref="field"
                v-model="alt"
                aria-label="Описание фотографии (alt)"
                :readonly="transitioning"
                rows="5"
                maxlength="500"
                placeholder="Что изображено на снимке?"
                @keydown.enter="enter"
              />
              <small>Enter — сохранить и перейти дальше. Shift + Enter — новая строка.</small>
            </label>
            <label v-if="current.hasLocation" class="flex items-center gap-2 text-sm"
              ><input
                type="checkbox"
                class="size-4"
                :checked="visible"
                :disabled="transitioning"
                @change="toggleLocation"
              />Показывать место съёмки</label
            >
            <p v-else class="muted">У снимка нет координат.</p>
            <p class="muted">Изменения применяются ко всем статьям с этой фотографией.</p>
            <div v-if="error" role="alert" class="space-y-2">
              <p class="error">{{ error }}</p>
              <div class="flex gap-3 text-sm underline">
                <button v-if="!conflict" :disabled="saving || transitioning" @click="flush()">
                  Повторить
                </button>
                <button :disabled="saving || transitioning" @click="reset">
                  {{ conflict ? 'Перечитать' : 'Вернуть сохранённое' }}
                </button>
              </div>
            </div>
            <p v-else role="status" class="muted flex min-h-6 items-center gap-1">
              <EditorIcon v-if="saved && !dirty && !saving" name="Check" />
              {{ saving ? 'Сохраняю…' : dirty ? 'Не сохранено' : saved ? 'Сохранено' : '' }}
            </p>
            <div class="mt-auto flex flex-wrap justify-between gap-2">
              <button
                class="secondary"
                :disabled="index <= 0 || transitioning"
                @click="navigate(() => select(queue[index - 1]))"
              >
                <EditorIcon name="ChevronRight" class="rotate-180" /> Назад
              </button>
              <button class="action" :disabled="transitioning" @click="next">
                {{ nextLabel }}
                <EditorIcon name="ChevronRight" />
              </button>
            </div>
          </div>
        </div>

        <div
          ref="strip"
          aria-label="Фотографии альбома"
          class="flex shrink-0 gap-1 overflow-x-auto pb-2"
        >
          <button
            v-for="photo in queue"
            :key="photo.id"
            :aria-current="photo.id === current.id"
            :aria-label="photo.alt || 'Фото без описания ' + photo.number"
            :title="photo.alt || 'Без описания'"
            :disabled="transitioning"
            class="relative w-20 shrink-0 focus-visible:outline-offset-[-3px]! lg:w-24"
            :class="{ 'opacity-55 hover:opacity-100': photo.id !== current.id }"
            @click="navigate(() => select(photo))"
          >
            <Photo :photo sizes="96px" alt="" fit="cover" class="aspect-4/3" />
            <span v-if="photo.alt" class="absolute right-0 bottom-0 bg-black/70 p-0.5 text-white"
              ><EditorIcon name="Check" class="size-4"
            /></span>
            <span
              v-if="photo.id === current.id"
              class="absolute inset-x-0 bottom-0 h-1 bg-sky-500"
            />
          </button>
        </div>
      </template>
    </div>
  </dialog>
</template>

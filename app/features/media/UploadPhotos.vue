<script setup lang="ts">
import EditorIcon from '~/features/editor/EditorIcon.vue';
import { byCaptureTime, preparePhoto, readMetadata } from './prepare';

interface Entry {
  file: File;
  url: string;
  uploadId: string;
  meta: Awaited<ReturnType<typeof readMetadata>>;
  done?: string;
  error?: string;
}

const props = defineProps<{ albumId?: string }>();
const busy = defineModel<boolean>('busy', { default: false });
const emit = defineEmits<{ uploaded: [ids: string[], complete: boolean] }>();

const files = ref<Entry[]>([]);
const visible = ref(true);
const error = ref('');
const progress = ref('');
const summary = ref('');
const withGps = computed(() => files.value.filter((item) => item.meta.location).length);
const unreadable = computed(
  () => files.value.filter(({ meta }) => meta.readError && !meta.location).length
);
const completed = computed(() => files.value.filter((item) => item.done).length);
const failed = computed(() => files.value.filter((item) => item.error));
const started = ref(false);

async function select(e: Event) {
  const input = e.target as HTMLInputElement;
  const selected = Array.from(input.files ?? []);
  input.value = '';
  if (!selected.length) return;
  if (files.value.length + selected.length > 500) {
    error.value = 'Выберите до 500 фотографий за раз.';
    return;
  }

  error.value = summary.value = '';
  busy.value = true;
  try {
    const entries: Entry[] = [];
    for (const [index, file] of selected.entries()) {
      progress.value = 'Читаю время съёмки и GPS · ' + (index + 1) + ' из ' + selected.length;
      const meta = await readMetadata(file);
      entries.push({ file, meta, uploadId: crypto.randomUUID(), url: URL.createObjectURL(file) });
    }
    const all = [...files.value, ...entries];
    files.value = all.sort(byCaptureTime(all));
  } finally {
    busy.value = false;
    progress.value = '';
  }
}

function clear() {
  for (const f of files.value) URL.revokeObjectURL(f.url);
  files.value = [];
  started.value = false;
  visible.value = true;
  error.value = '';
}

function remove(i: number) {
  const item = files.value[i];
  if (item) URL.revokeObjectURL(item.url);
  files.value.splice(i, 1);
  if (files.value.length === completed.value) clear();
}

async function upload() {
  if (busy.value) return;
  started.value = true;
  busy.value = true;
  error.value = summary.value = '';
  const ids: string[] = [];
  let lock: WakeLockSentinel | undefined;

  try {
    lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
    for (const [i, item] of files.value.entries()) {
      if (item.done) continue;
      item.error = undefined;
      progress.value = item.file.name;
      try {
        const before = files.value.slice(i + 1).find((next) => next.done)?.done;
        const body = await preparePhoto(item.file, item.meta, {
          visible: visible.value,
          albumId: props.albumId || undefined,
          uploadId: item.uploadId,
          before
        });
        const photo = await $fetch('/api/admin/photos', {
          method: 'POST',
          headers: { 'X-Editor': 'sakalou' },
          body,
          retry: 0
        });
        if (!photo?.id) throw Error('Повторите вход в редактор.');
        item.done = photo.id;
        ids.push(photo.id);
      } catch (e) {
        const response = (e as { data?: { data?: { message?: string }; message?: string } }).data;
        item.error =
          response?.data?.message ??
          response?.message ??
          (e instanceof Error ? e.message : 'Ошибка загрузки.');
      }
    }
    const complete = completed.value === files.value.length;
    summary.value = 'Загружено ' + completed.value + ' из ' + files.value.length;
    if (complete) clear();
    if (ids.length) emit('uploaded', ids, complete);
  } finally {
    void lock?.release().catch(() => {});
    busy.value = false;
    progress.value = '';
  }
}

function warn(event: BeforeUnloadEvent) {
  if (!busy.value && !files.value.length) return;
  event.preventDefault();
  event.returnValue = true;
}

defineExpose({ hasFiles: computed(() => files.value.length > 0) });

onMounted(() => window.addEventListener('beforeunload', warn));
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warn);
  clear();
});
</script>

<template>
  <div class="space-y-3">
    <div v-if="!started" class="flex flex-wrap gap-3">
      <label class="action cursor-pointer focus-within:ring-2"
        ><EditorIcon name="Plus" />{{ files.length ? 'Добавить ещё' : 'Загрузить фото'
        }}<input
          class="sr-only"
          type="file"
          multiple
          accept=".heic,.heif,.jpg,.jpeg,.webp,.png,image/heic,image/heif,image/jpeg,image/png,image/webp"
          :disabled="busy"
          @change="select"
      /></label>
      <slot v-if="!files.length" />
    </div>

    <p class="muted">
      HEIF, HEIC, JPEG, PNG, WebP. После загрузки фото доступно по прямой ссылке, даже если статья
      ещё в черновиках.
    </p>
    <p v-if="progress" role="status" class="wrap-anywhere">{{ progress }}</p>
    <p v-if="summary" role="status">{{ summary }}</p>

    <section v-if="files.length" class="space-y-3">
      <div v-if="!started" class="text-sm" role="status">
        <p>С GPS — {{ withGps }} из {{ files.length }}</p>
        <p v-if="unreadable" class="text-amber-800 dark:text-amber-300">
          Не удалось прочитать EXIF у {{ unreadable }} из {{ files.length }} фото. Они загрузятся
          без координат.
        </p>
      </div>

      <div
        class="grid max-h-[38svh] grid-cols-[repeat(auto-fill,minmax(78px,1fr))] gap-1 overflow-y-auto"
      >
        <div
          v-for="(item, i) in files"
          :key="item.uploadId"
          class="relative aspect-square overflow-hidden bg-neutral-100 dark:bg-neutral-800"
        >
          <span
            class="absolute inset-x-1 top-9 line-clamp-2 text-xs leading-3 wrap-anywhere"
            :title="item.file.name"
            >{{ item.file.name }}</span
          >
          <img
            :src="item.url"
            loading="lazy"
            class="absolute inset-0 size-full object-cover"
            :alt="item.file.name"
            @error="($event.target as HTMLImageElement).style.display = 'none'"
          />
          <span
            v-if="!started"
            class="absolute bottom-0 left-0 px-1 text-xs text-white"
            :class="
              item.meta.location
                ? 'bg-emerald-800'
                : item.meta.readError
                  ? 'bg-amber-800'
                  : 'bg-black/75'
            "
          >
            {{ item.meta.location ? 'Есть GPS' : item.meta.readError ? 'Ошибка EXIF' : 'Без GPS' }}
          </span>

          <span v-if="item.done" class="absolute top-0 right-0 bg-black/70 p-1 text-white"
            ><EditorIcon name="Check"
          /></span>
          <button
            v-else-if="!busy"
            class="absolute top-0 right-0 size-9 bg-black/70 text-xl text-white"
            type="button"
            :aria-label="'Убрать из очереди ' + item.file.name"
            @click="remove(i)"
          >
            ×
          </button>
          <span
            v-if="item.error"
            class="absolute bottom-0 left-0 bg-red-800 px-1 text-xs text-white"
            >Ошибка</span
          >
        </div>
      </div>

      <label class="flex items-center gap-2 text-sm"
        ><input
          v-model="visible"
          type="checkbox"
          class="size-5 shrink-0"
          :disabled="busy || started"
        />Показывать место съёмки для всей пачки, если есть GPS</label
      >
      <p class="muted">
        Координаты появятся только в статьях, где разрешён показ мест съёмки. Описания можно
        заполнить позже в медиатеке.
      </p>

      <div v-if="busy && started">
        <progress
          class="w-full"
          :value="completed"
          :max="files.length"
          aria-label="Загрузка фотографий"
        />
        <p>Загружено {{ completed }} из {{ files.length }}. Оставьте страницу открытой.</p>
      </div>

      <div v-if="!busy" class="flex flex-wrap gap-3">
        <button type="button" class="action" @click="upload">
          {{
            started
              ? 'Повторить загрузку (' + failed.length + ')'
              : 'Загрузить (' + files.length + ')'
          }}
        </button>
        <button type="button" class="secondary" @click="clear">Очистить очередь</button>
      </div>

      <ul v-if="failed.length" class="error text-sm wrap-anywhere" role="alert">
        <li v-for="item in failed" :key="item.uploadId">{{ item.file.name }} — {{ item.error }}</li>
      </ul>
    </section>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
  </div>
</template>

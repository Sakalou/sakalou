<script setup lang="ts">
import { Photo } from '~/entities/photo';
import type { PublicPhoto } from '#shared/types/photo';
import { UploadPhotos, albumOptions } from '~/features/media';
export interface AlbumPosition {
  top: number;
  count: number;
  anchor?: string;
  delta?: number;
}
const props = defineProps<{
  cover: boolean;
  insertedPhotos: ReadonlySet<string>;
  initialAlbum: string;
  positions: Record<string, AlbumPosition>;
}>();
const emit = defineEmits<{
  pick: [photo: PublicPhoto];
  close: [];
  selectAlbum: [id: string];
  remember: [album: string, position: AlbumPosition];
}>();
const dialog = useTemplateRef('dialog');
const grid = useTemplateRef('grid');
const header = useTemplateRef('header');
let shownAlbum = '';
let shownQuery = '';
function remember() {
  const el = dialog.value;
  if (!el || !grid.value || !shownAlbum || shownQuery || !items.value.length || loading.value)
    return;
  const edge = header.value?.getBoundingClientRect().bottom ?? 0;
  const anchor = Array.from(grid.value.children).find(
    (child) => child.getBoundingClientRect().bottom > edge
  );
  emit('remember', shownAlbum, {
    top: el.scrollTop,
    count: offset.value,
    anchor: anchor?.getAttribute('data-photo') ?? undefined,
    delta: anchor ? anchor.getBoundingClientRect().top - edge : undefined
  });
}
function restore(position?: AlbumPosition) {
  const el = dialog.value;
  if (!el || !grid.value || !position || !Number.isFinite(position.top)) return;
  // Привязка к снимку сохраняет место при смене числа колонок.
  const anchor = Array.from(grid.value.children).find(
    (child) => child.getAttribute('data-photo') === position.anchor
  );
  if (anchor && position.top > 0 && typeof position.delta === 'number' && header.value) {
    el.scrollTop +=
      anchor.getBoundingClientRect().top -
      header.value.getBoundingClientRect().bottom -
      position.delta;
  } else el.scrollTop = position.top;
}
function close(photo?: PublicPhoto) {
  remember();
  if (photo) emit('pick', photo);
  else emit('close');
}
const search = ref('');
const items = ref<PublicPhoto[]>([]);
const loading = ref(false);
const uploading = ref(false);
const busy = computed(() => loading.value || uploading.value);
const error = ref('');
const offset = ref(0);
const more = ref(false);
const album = ref(props.initialAlbum);
const { data: albums, execute: loadAlbums } = useFetch('/api/admin/albums', {
  server: false,
  immediate: false
});
const options = computed(() => albumOptions(albums.value ?? []));
async function load(reset = false) {
  if (loading.value) return;
  if (reset) {
    remember();
    shownAlbum = album.value;
    shownQuery = search.value.trim();
    items.value = [];
    offset.value = 0;
    more.value = false;
    if (dialog.value) dialog.value.scrollTop = 0;
  }
  const position = reset && shownAlbum && !shownQuery ? props.positions[shownAlbum] : undefined;
  const total =
    position && position.top > 0 && Number.isSafeInteger(position.count)
      ? Math.max(24, position.count)
      : 24;
  loading.value = true;
  error.value = '';
  try {
    let remaining = total;
    do {
      const limit = Math.min(remaining, 240);
      const page = await $fetch('/api/admin/photos', {
        query: { q: shownQuery, album: shownAlbum, offset: offset.value, limit }
      });
      items.value.push(...page.items);
      offset.value += limit;
      more.value = page.more;
      remaining -= limit;
    } while (remaining > 0 && more.value);
    await nextTick();
    restore(position);
  } catch {
    error.value = 'Не удалось загрузить медиатеку. Повторите вход.';
  } finally {
    loading.value = false;
  }
}
function selectAlbum() {
  emit('selectAlbum', album.value);
  load(true);
}
function uploaded() {
  // Новые фото доступны в общем списке. Запомненный выбор не сбрасываем.
  search.value = album.value = '';
  load(true);
}
onMounted(async () => {
  dialog.value?.showModal();
  loading.value = true;
  await loadAlbums();
  if (album.value && albums.value && !albums.value.some((a) => a.id === album.value)) {
    album.value = '';
    emit('selectAlbum', '');
  }
  loading.value = false;
  await load(true);
  window.addEventListener('pagehide', remember);
});
onBeforeUnmount(() => window.removeEventListener('pagehide', remember));
</script>
<template>
  <dialog
    ref="dialog"
    class="m-auto max-h-[90svh] w-[min(94vw,900px)] rounded-2xl bg-(--surface) text-inherit backdrop:bg-black/50"
    @cancel.prevent="!busy && close()"
  >
    <div
      ref="header"
      class="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-(--line) bg-(--surface) p-5"
    >
      <h2 class="text-xl font-semibold">{{ cover ? 'Выбрать обложку' : 'Вставить фотографию' }}</h2>
      <button aria-label="Закрыть" :disabled="busy" class="px-2 text-2xl" @click="close()">
        ×
      </button>
    </div>
    <div class="space-y-5 p-5">
      <div class="flex flex-wrap gap-3">
        <label class="field min-w-0"
          ><select
            v-model="album"
            aria-label="Альбом"
            class="max-w-72"
            :disabled="busy"
            @change="selectAlbum"
          >
            <option value="">Все альбомы</option>
            <option v-for="a in options" :key="a.id" :value="a.id">{{ a.label }}</option>
          </select></label
        >
        <form class="flex grow gap-2" @submit.prevent="load(true)">
          <label class="field grow"
            ><input
              v-model="search"
              type="search"
              maxlength="120"
              aria-label="Поиск по описанию"
              placeholder="Поиск по описанию" /></label
          ><button class="secondary" :disabled="busy">Найти</button>
        </form>
      </div>
      <UploadPhotos v-model:busy="uploading" :inert="loading" @uploaded="uploaded" />
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <p v-else-if="!busy && !items.length" class="muted">Нет подходящих фотографий.</p>
      <div ref="grid" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          v-for="photo in items"
          :key="photo.id"
          :data-photo="photo.id"
          :disabled="busy"
          class="group relative min-w-0 text-left"
          @click="close(photo)"
        >
          <Photo
            :photo="photo"
            alt=""
            sizes="195px"
            fit="cover"
            class="aspect-4/3 overflow-hidden rounded-lg group-hover:ring-2 group-hover:ring-emerald-700"
          />
          <span
            v-if="insertedPhotos.has(photo.id)"
            class="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-emerald-900 px-2 py-1 text-xs font-medium text-white shadow-sm"
          >
            <span aria-hidden="true">✓</span> В тексте
          </span>
          <span class="mt-1 block truncate text-sm">{{ photo.alt }}</span>
        </button>
      </div>
      <button v-if="more" class="secondary" :disabled="busy" @click="load()">Показать ещё</button>
    </div>
  </dialog>
</template>

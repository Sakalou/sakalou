<script setup lang="ts">
import AlbumGrid from './AlbumGrid.vue';
import PhotoGrid from './PhotoGrid.vue';
import { albumTrail, mediaError, writeAlbum, type Album } from './albums';

const props = defineProps<{ albums: Album[]; destination: Album }>();
const emit = defineEmits<{ close: []; imported: [] }>();

const source = ref('');
const trail = computed(() => albumTrail(props.albums, source.value));
const current = computed(() => trail.value.at(-1));
const search = ref('');
const page = ref(1);
const selected = ref<string[]>([]);
const busy = ref(false);
const error = ref('');
const heading = useTemplateRef('heading');

function open(id: string) {
  source.value = id;
  page.value = 1;
}

function changePage(number: number) {
  page.value = number;
  heading.value?.focus({ preventScroll: true });
  heading.value?.scrollIntoView({ block: 'start' });
}

function load(album: string, page: number, signal: AbortSignal) {
  return $fetch('/api/admin/photos', {
    query: { album, page, destination: props.destination.id },
    signal
  });
}

const data = shallowRef<Awaited<ReturnType<typeof load>>>();
const failed = ref(false);
const retry = ref(0);

watch([source, page, retry], async ([album, number], _, onCleanup) => {
  data.value = undefined;
  failed.value = false;
  if (!album) return;
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  try {
    const result = await load(album, number, controller.signal);
    if (controller.signal.aborted) return;
    if (!result.pagination) throw Error();
    if (number > result.pagination.totalPages) {
      page.value = result.pagination.totalPages;
      return;
    }
    data.value = result;
  } catch {
    if (!controller.signal.aborted) failed.value = true;
  }
});

async function save() {
  if (busy.value || !selected.value.length) return;
  busy.value = true;
  error.value = '';
  try {
    await writeAlbum({ type: 'add', id: props.destination.id, ids: selected.value });
    emit('imported');
  } catch (e) {
    error.value = mediaError(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UiDialog
    title="Импорт фото"
    class="h-dvh max-h-dvh w-full max-w-full flex-col overflow-hidden open:flex sm:h-[90dvh] sm:w-[min(1440px,94vw)] sm:rounded-xl"
    :busy
    @close="emit('close')"
  >
    <div
      class="max-h-[28dvh] shrink-0 space-y-3 overflow-y-auto border-b border-(--line) px-4 py-3 sm:px-6"
      :inert="busy"
    >
      <nav
        aria-label="Источник фотографий"
        class="flex flex-wrap items-center gap-2 text-sm wrap-anywhere"
      >
        <button v-if="source" class="hover:underline" @click="open('')">Альбомы</button>
        <span v-else>Альбомы</span>
        <template v-for="album in trail" :key="album.id">
          <span aria-hidden="true">›</span>
          <span v-if="album.id === source" class="muted" aria-current="page">{{
            album.title
          }}</span>
          <button v-else class="hover:underline" @click="open(album.id)">{{ album.title }}</button>
        </template>
      </nav>
      <label v-if="!source" class="field">
        <input
          v-model="search"
          type="search"
          placeholder="Поиск по названию альбома"
          aria-label="Поиск по названию альбома"
          maxlength="120"
        />
      </label>
    </div>

    <div
      :key="source"
      class="min-h-0 grow space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6"
      :inert="busy"
    >
      <AlbumGrid :albums :parent="source" :search :destination="destination.id" @open="open">
        <template #empty>
          <p v-if="!source" class="muted">
            {{ search ? 'Альбомы не найдены' : 'Нет других альбомов для импорта.' }}
          </p>
        </template>
      </AlbumGrid>

      <template v-if="current">
        <h3 ref="heading" tabindex="-1" class="scroll-mt-4 text-xl font-semibold">
          Фотографии · {{ current.count }}
        </h3>
        <p v-if="failed" role="alert" class="error">
          Не удалось загрузить фотографии.
          <button class="underline" @click="retry++">Повторить</button>
        </p>
        <p v-else-if="!data?.pagination" role="status">Загрузка…</p>
        <p v-else-if="!data.items.length" class="muted">В альбоме пока нет фотографий.</p>
        <PhotoGrid
          v-else
          v-model="selected"
          picker
          :photos="data.items"
          :page="page"
          :total-pages="data.pagination.totalPages"
          :cover-id="current.coverPhotoId"
          @navigate="changePage"
        />
      </template>
    </div>

    <footer
      class="flex shrink-0 flex-wrap items-center gap-2 border-t border-(--line) px-4 py-3 sm:px-6"
    >
      <p v-if="error" class="error w-full" role="alert">{{ error }}</p>
      <p class="min-w-0 grow basis-48 truncate text-sm" :title="destination.title">
        В альбом «{{ destination.title }}»
      </p>
      <span class="text-sm tabular-nums" role="status">Выбрано {{ selected.length }} из 500</span>
      <button
        v-if="selected.length"
        class="text-sm underline"
        :disabled="busy"
        @click="selected = []"
      >
        Снять выделение
      </button>
      <button class="secondary" :disabled="busy" @click="emit('close')">Отмена</button>
      <button class="action" :disabled="busy || !selected.length" @click="save">
        {{ busy ? 'Добавляем…' : 'Добавить в альбом' }}
      </button>
    </footer>
  </UiDialog>
</template>

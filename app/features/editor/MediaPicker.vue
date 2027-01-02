<script setup lang="ts">
import { UiDialog } from '#components';
import { Photo } from '~/entities/photo';
import type { PublicPhoto } from '#shared/types/photo';
import EditorIcon from './EditorIcon.vue';
import { slide, useGallery } from '~/entities/photo/gallery';
import {
  UploadPhotos,
  albumOptions,
  albumPath,
  applyPhotoAlt,
  listenPhotoAlt,
  type PhotoAlt
} from '~/features/media';

export interface AlbumPosition {
  top: number;
  count: number;
  anchor?: string;
  delta?: number;
}

const props = defineProps<{
  cover: boolean;
  inline?: boolean;
  insertedPhotos: ReadonlySet<string>;
  initialAlbum: string;
  positions: Record<string, AlbumPosition>;
}>();

const emit = defineEmits<{
  pick: [photo: PublicPhoto];
  dragPhoto: [photo: PublicPhoto | undefined];
  close: [];
  selectAlbum: [id: string];
  remember: [album: string, position: AlbumPosition];
}>();

const ask = useConfirmation();
const gallery = useGallery();

const scroller = useTemplateRef('scroller');
const sentinel = useTemplateRef('sentinel');

const hideUsed = ref(false);
const showUpload = ref(false);
const adding = ref(false);

const visible = computed(() =>
  hideUsed.value ? items.value.filter((photo) => !props.insertedPhotos.has(photo.id)) : items.value
);

const used = computed(
  () => items.value.filter((photo) => props.insertedPhotos.has(photo.id)).length
);

const uploader = useTemplateRef('uploader');
const missingAlt = 'Добавьте описание фотографии в медиатеке';
const available = (photo: PublicPhoto) =>
  !!photo.alt.trim() && (props.cover || !props.insertedPhotos.has(photo.id));

function drag(event: DragEvent, photo: PublicPhoto) {
  if (!event.dataTransfer || !available(photo)) {
    event.preventDefault();
    return;
  }
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData('application/x-sakalou-photo', photo.id);
  emit('dragPhoto', photo);
}

async function zoom(index: number) {
  if (loading.value) return;
  if (album.value && more.value) {
    await load(false, undefined, true);
    if (error.value) return;
  }
  await gallery(
    visible.value.map((p) => slide(p, p.alt)),
    scroller.value?.closest('dialog') ?? undefined,
    index
  );
}

let observer: IntersectionObserver | undefined;
let timer: ReturnType<typeof setTimeout>;

function toggleUpload() {
  showUpload.value = !showUpload.value;
  if (showUpload.value && scroller.value) scroller.value.scrollTop = 0;
}

function scheduleRemember() {
  clearTimeout(timer);
  timer = setTimeout(remember, 200);
}

const grid = useTemplateRef('grid');
const header = useTemplateRef('header');

let shownAlbum = '';
let shownQuery = '';

function remember() {
  const el = scroller.value;
  if (
    !el?.clientHeight ||
    !grid.value ||
    !shownAlbum ||
    shownQuery ||
    !items.value.length ||
    loading.value
  )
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
  const el = scroller.value;
  if (!el?.clientHeight || !grid.value || !position || !Number.isFinite(position.top)) return;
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

async function close(photo?: PublicPhoto) {
  remember();
  if (busy.value || (photo && !available(photo))) return;
  if (
    !props.inline &&
    uploader.value?.hasFiles &&
    !(await ask('Закрыть окно и очистить очередь загрузки?', 'Очистить очередь'))
  )
    return;
  if (photo) emit('pick', photo);
  else emit('close');
}

const search = ref('');
const items = ref<(PublicPhoto & PhotoAlt)[]>([]);
const pendingAlt = new Map<string, PhotoAlt>();
let stopListening: (() => void) | undefined;
const loading = ref(false);
const uploading = ref(false);

const busy = computed(() => loading.value || uploading.value || adding.value);

const error = ref('');
const offset = ref(0);
const more = ref(false);
const album = ref(props.initialAlbum);

const { data: albums, execute: loadAlbums } = useFetch('/api/admin/albums', {
  server: false,
  immediate: false
});

const options = computed(() => albumOptions(albums.value ?? []));

async function load(reset = false, uploadedIds?: string[], rest = false) {
  if (loading.value) return;
  if (reset) {
    remember();
    shownAlbum = album.value;
    shownQuery = search.value.trim();
    items.value = [];
    offset.value = 0;
    more.value = false;
    if (scroller.value) scroller.value.scrollTop = 0;
  }
  const position =
    !uploadedIds && reset && shownAlbum && !shownQuery ? props.positions[shownAlbum] : undefined;
  const albumSize = albums.value?.find((a) => a.id === album.value)?.count;
  const total =
    (rest || uploadedIds) && albumSize
      ? albumSize
      : position && position.top > 0 && Number.isSafeInteger(position.count)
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
      for (const photo of page.items) {
        const update = pendingAlt.get(photo.id);
        if (update) applyPhotoAlt(photo, update);
      }
      items.value.push(...page.items);
      offset.value += limit;
      more.value = page.more && page.items.length > 0;
      remaining -= limit;
    } while (remaining > 0 && more.value);
    if (reset) {
      await nextTick();
      restore(position);
      if (uploadedIds && album.value && grid.value && scroller.value) {
        const added = Array.from(grid.value.children).find((el) =>
          uploadedIds.includes(el.getAttribute('data-photo') ?? '')
        );
        if (added && header.value)
          scroller.value.scrollTop +=
            added.getBoundingClientRect().top - header.value.getBoundingClientRect().bottom;
      }
    }
  } catch {
    error.value = 'Не удалось загрузить медиатеку. Повторите вход.';
  } finally {
    pendingAlt.clear();
    loading.value = false;
  }
}

function selectAlbum() {
  emit('selectAlbum', album.value);
  load(true);
}

async function uploaded(ids: string[], complete: boolean) {
  adding.value = true;
  try {
    search.value = '';
    showUpload.value = !complete;
    await loadAlbums();
    await load(true, ids);
  } finally {
    adding.value = false;
  }
}

onBeforeRouteLeave(() => !uploading.value && !adding.value);

watch(
  sentinel,
  (el, old) => {
    if (old) observer?.unobserve(old);
    if (el) observer?.observe(el);
  },
  { flush: 'post' }
);

function updateDescription(update: PhotoAlt) {
  const photo = items.value.find((item) => item.id === update.id);
  if (photo) applyPhotoAlt(photo, update);
  else if (loading.value && (pendingAlt.get(update.id)?.revision ?? -1) < update.revision)
    pendingAlt.set(update.id, update);
}

onMounted(async () => {
  stopListening = listenPhotoAlt(updateDescription);
  if (props.inline && scroller.value) {
    observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some((entry) => entry.isIntersecting) &&
          more.value &&
          !busy.value &&
          !error.value
        )
          void load();
      },
      { root: scroller.value, rootMargin: '240px' }
    );
  }
  window.addEventListener('pagehide', remember);
  loading.value = true;
  await loadAlbums();
  if (album.value && albums.value && !albums.value.some((a) => a.id === album.value)) {
    album.value = '';
    emit('selectAlbum', '');
  }
  loading.value = false;
  await load(true);
});

onBeforeUnmount(() => {
  stopListening?.();
  clearTimeout(timer);
  remember();
  observer?.disconnect();
  window.removeEventListener('pagehide', remember);
});
</script>

<template>
  <component
    :is="inline ? 'div' : UiDialog"
    v-bind="inline ? {} : { title: cover ? 'Выбрать обложку' : 'Вставить фотографию', busy }"
    :class="
      inline
        ? 'flex min-h-0 flex-col'
        : 'max-h-[90svh] w-[min(94vw,900px)] rounded-xl open:flex open:flex-col'
    "
    @close="close()"
  >
    <div
      ref="scroller"
      :tabindex="inline ? undefined : -1"
      :autofocus="!inline"
      class="min-h-0 overflow-y-auto overscroll-contain"
      :class="{ 'px-1 pb-3': inline }"
      @scroll.passive="scheduleRemember"
    >
      <div
        ref="header"
        class="sticky top-0 z-10 space-y-3 pb-3"
        :class="inline ? 'bg-white dark:bg-neutral-900' : 'bg-(--surface) p-5'"
      >
        <label class="field"
          ><select
            v-model="album"
            aria-label="Альбом"
            :disabled="busy || uploader?.hasFiles"
            @change="selectAlbum"
          >
            <option value="">Все альбомы</option>
            <option v-for="a in options" :key="a.id" :value="a.id">{{ a.label }}</option>
          </select></label
        >

        <form class="flex gap-2" @submit.prevent="load(true)">
          <label class="field min-w-0 grow"
            ><input
              v-model="search"
              type="search"
              maxlength="120"
              aria-label="Поиск по описанию"
              placeholder="Поиск по описанию"
              :disabled="busy"
              @search="!search && load(true)"
          /></label>

          <button
            class="grid w-9 place-items-center rounded-lg border border-(--line)"
            :disabled="busy"
            title="Найти"
            aria-label="Найти"
          >
            <EditorIcon name="MagnifyingGlass" />
          </button>

          <button
            type="button"
            class="grid w-9 place-items-center rounded-lg border border-(--line)"
            :aria-expanded="showUpload"
            title="Загрузить фото"
            aria-label="Загрузить фото"
            @click="toggleUpload"
          >
            <EditorIcon name="Plus" />
          </button>
        </form>

        <div v-if="!cover" class="flex items-center gap-2 text-sm">
          <label class="flex items-center gap-2"
            ><input v-model="hideUsed" type="checkbox" />Скрыть вставленные</label
          >
          <span title="Вставлено из загруженных миниатюр" class="muted ml-auto"
            >{{ used }} из {{ items.length }}{{ more ? '+' : '' }}</span
          >
        </div>
      </div>

      <div class="space-y-3" :class="{ 'px-5 pb-5': !inline }">
        <UploadPhotos
          v-show="showUpload"
          ref="uploader"
          v-model:busy="uploading"
          :album-id="album"
          :inert="loading || adding"
          @uploaded="uploaded"
        />

        <p v-if="error" role="alert" class="error">{{ error }}</p>
        <p v-else-if="!busy && !visible.length && !more" class="muted">
          Нет подходящих фотографий.
        </p>

        <div
          ref="grid"
          class="grid grid-cols-[repeat(auto-fill,minmax(min(156px,100%),1fr))] gap-1"
        >
          <div
            v-for="(photo, index) in visible"
            :key="photo.id"
            :data-photo="photo.id"
            class="group relative"
          >
            <button
              class="block w-full overflow-hidden group-hover:opacity-90"
              :class="{
                'cursor-grab active:cursor-grabbing': inline && available(photo),
                'opacity-50': !photo.alt.trim()
              }"
              :title="photo.alt.trim() || missingAlt"
              :aria-label="photo.alt.trim() || missingAlt"
              :disabled="!available(photo)"
              :draggable="!!inline && available(photo)"
              @dragstart="drag($event, photo)"
              @dragend="emit('dragPhoto', undefined)"
              @click="close(photo)"
            >
              <Photo
                :photo="photo"
                sizes="210px"
                fit="cover"
                alt=""
                class="pointer-events-none aspect-4/3 select-none"
              />
            </button>

            <NuxtLink
              v-if="!photo.alt.trim()"
              :to="album ? albumPath(album) : '/admin/media?view=all'"
              target="_blank"
              rel="noopener"
              :title="missingAlt"
              :aria-label="missingAlt"
              class="absolute top-0 left-0 grid size-8 place-items-center bg-black/70 text-white"
            >
              <EditorIcon name="ExclamationTriangle" />
            </NuxtLink>
            <span
              v-else-if="insertedPhotos.has(photo.id)"
              class="pointer-events-none absolute top-0 left-0 grid size-8 place-items-center bg-black/70 text-white"
            >
              <EditorIcon name="Check" /><span class="sr-only">В тексте</span>
            </span>

            <button
              v-if="inline || !photo.alt.trim()"
              class="absolute top-0 right-0 grid size-8 place-items-center bg-black/70 text-white group-focus-within:opacity-100 group-hover:opacity-100"
              :class="{ 'opacity-0': !!photo.alt.trim() }"
              :aria-label="'Посмотреть: ' + (photo.alt || 'фотография без описания')"
              title="Посмотреть"
              @click="zoom(index)"
            >
              <SiteIcon name="magnifying-glass-plus" />
            </button>
          </div>
        </div>

        <p v-if="busy && !uploading" class="muted" role="status">Загрузка…</p>
        <button v-else-if="more" ref="sentinel" class="secondary" @click="load()">
          Показать ещё
        </button>
      </div>
    </div>
  </component>
</template>

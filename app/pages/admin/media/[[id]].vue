<script setup lang="ts">
import EditorIcon from '~/features/editor/EditorIcon.vue';
import { slide, useGallery } from '~/entities/photo/gallery';
import {
  AlbumDescriptions,
  AlbumGrid,
  ImportPhotos,
  PhotoGrid,
  RemovePhotos,
  albumPhotos,
  albumPath,
  albumTrail,
  UploadPhotos,
  AlbumForm,
  PhotoDetails,
  albumOptions,
  mediaError,
  writeAlbum
} from '~/features/media';
import type { PublicPhoto } from '#shared/types/photo';

definePageMeta({ layout: 'admin', key: false });

const ask = useConfirmation();
const route = useRoute();
const router = useRouter();

const views = { albums: 'Альбомы', all: 'Все фото', unused: 'Не используются', trash: 'Корзина' };

const albumId = computed(() => String(route.params.id || route.query.album || ''));
const view = computed(() => {
  if (albumId.value) return 'all';
  const key = route.query.view;
  return key === 'trash' || key === 'unused' || key === 'all' ? key : 'albums';
});
const overview = computed(() => view.value === 'albums');
const sort = computed(() => (typeof route.query.sort === 'string' ? route.query.sort : 'new'));
const page = computed(() => Math.min(400000, parsePage(route.query.page) ?? 1));

const q = computed(() => (typeof route.query.q === 'string' ? route.query.q.slice(0, 120) : ''));

const search = ref(q.value);

watch(q, (v) => (search.value = v));

const {
  data: albums,
  refresh: refreshAlbums,
  status: albumStatus,
  error: albumsError
} = await useFetch('/api/admin/albums', { server: false, query: { covers: 1 } });

const options = computed(() => albumOptions(albums.value ?? []));
const album = computed(() => albums.value?.find((a) => a.id === albumId.value));

const title = computed(() => album.value?.title ?? views[view.value]);
const crumbs = computed(() => {
  if (overview.value) return [{ label: title.value }];

  const parents = albumTrail(albums.value ?? [], albumId.value).slice(0, -1);
  return [
    { label: views.albums, to: '/admin/media' },
    ...parents.map((parent) => ({ label: parent.title, to: albumPath(parent.id) })),
    { label: title.value }
  ];
});

const query = computed(() => ({
  album: albumId.value,
  q: q.value,
  page: page.value,
  view: overview.value ? 'all' : view.value
}));

const { data, status, refresh } = await useAsyncData(
  'media-grid',
  () =>
    overview.value
      ? Promise.resolve({ items: [], more: false, pagination: undefined, missingAlt: undefined })
      : $fetch('/api/admin/photos', { query: query.value }),
  { server: false, watch: [query] }
);

watchEffect(() => {
  if (overview.value) return;

  const pages = data.value?.pagination;
  if (pages && pages.page === page.value && pages.page > pages.totalPages) {
    void router.replace({
      query: { ...route.query, page: pages.totalPages > 1 ? pages.totalPages : undefined }
    });
  }
});

const importing = ref(false);
const removing = ref(false);
const describing = ref(false);
const active = ref<PublicPhoto>();
const form = ref<'new' | 'edit'>();
const selected = ref<string[]>([]);
const destination = ref('');
const busy = ref(false);
const uploader = useTemplateRef('uploader');
const uploading = ref(false);
const notice = ref('');
const error = ref('');

watch([albumId, view, q], () => {
  selected.value = [];
  active.value = undefined;
  destination.value = '';
  notice.value = '';
  error.value = '';
});

const openGallery = useGallery();

const loadingAlbum = ref(false);

async function preview(index: number) {
  if (!albumId.value) {
    await openGallery(
      (data.value?.items ?? []).map((p) => slide(p)),
      undefined,
      index
    );
    return;
  }

  const path = route.fullPath;
  const id = albumId.value;
  if (!id || loadingAlbum.value) return;
  loadingAlbum.value = true;
  error.value = '';
  try {
    const photos = await albumPhotos(id, q.value);
    if (path !== route.fullPath) return;
    const pictures = photos.map((p) => slide(p, p.caption ?? undefined));
    await openGallery(pictures, undefined, (page.value - 1) * MEDIA_PAGE_SIZE + index);
  } catch {
    error.value = 'Не удалось открыть альбом.';
  } finally {
    loadingAlbum.value = false;
  }
}

function closeDescriptions(changed: boolean) {
  describing.value = false;
  if (changed) void Promise.all([refreshAlbums(), refresh()]);
}

function openAlbum(id: string) {
  return router.push(albumPath(id));
}

async function reload() {
  selected.value = [];
  active.value = undefined;
  await Promise.all([refreshAlbums(), refresh()]);
}

async function imported() {
  importing.value = false;
  await reload();
  notice.value = 'Фотографии добавлены в альбом.';
}

async function savedAlbum(id: string) {
  form.value = undefined;
  await openAlbum(id);
  await reload();
}

async function removed() {
  removing.value = false;
  error.value = '';
  await reload();
  notice.value = 'Фотографии убраны из альбома.';
}

async function addSelected() {
  if (!destination.value || !selected.value.length) return;
  busy.value = true;
  error.value = notice.value = '';
  try {
    await writeAlbum({ type: 'add', id: destination.value, ids: selected.value });
    await reload();
    notice.value = 'Фотографии добавлены в альбом.';
  } catch (e) {
    error.value = mediaError(e);
  } finally {
    busy.value = false;
  }
}

function canLeave() {
  if (uploading.value || busy.value || importing.value || removing.value) return false;

  return (
    !uploader.value?.hasFiles ||
    ask('Покинуть альбом? Очередь загрузки будет очищена.', 'Покинуть альбом')
  );
}

onBeforeRouteUpdate((to) => {
  if (uploading.value || removing.value) return false;
  if (String(to.params.id || to.query.album || '') !== albumId.value) return canLeave();
});

onBeforeRouteLeave(canLeave);
</script>

<template>
  <div class="space-y-4">
    <section class="min-w-0 space-y-4">
      <p v-if="albumsError" role="alert" class="error">
        Не удалось загрузить альбомы.
        <button class="underline" @click="refreshAlbums()">Повторить</button>
      </p>
      <p v-else-if="(albumId || overview) && !albums && albumStatus !== 'success'" role="status">
        Загрузка…
      </p>
      <p v-else-if="albumId && !album">
        Альбом не найден. <NuxtLink to="/admin/media" class="underline">Все альбомы</NuxtLink>
      </p>
      <template v-else>
        <AdminBreadcrumbs :items="crumbs" :inert="uploading || busy" />

        <header class="mb-5 flex flex-wrap items-center justify-between gap-4">
          <PageTitle class="min-w-0 wrap-anywhere">{{ title }}</PageTitle>
          <button v-if="overview" class="action" @click="form = 'new'">
            <EditorIcon name="Plus" /> Новый альбом
          </button>
        </header>

        <nav
          v-if="!albumId"
          :aria-label="views.albums"
          class="flex flex-wrap gap-x-4 text-sm sm:gap-x-6"
          :inert="busy || uploading"
        >
          <NuxtLink
            v-for="(label, key) in views"
            :key="key"
            :to="key === 'albums' ? '/admin/media' : { path: '/admin/media', query: { view: key } }"
            class="border-b-2 py-2 font-medium"
            :class="
              view === key
                ? 'border-(--accent) text-(--accent)'
                : 'border-transparent text-gray-500 hover:underline dark:text-neutral-400'
            "
            >{{ label }}</NuxtLink
          >
        </nav>

        <p v-if="album?.description" class="muted">{{ album.description }}</p>
        <UploadPhotos
          v-if="album"
          ref="uploader"
          :key="album.id"
          v-model:busy="uploading"
          :inert="busy"
          :album-id="album.id"
          @uploaded="reload"
        >
          <button class="secondary" @click="importing = true">
            <EditorIcon name="Album" /> Импорт фото
          </button>
        </UploadPhotos>

        <div
          v-if="album"
          class="flex flex-wrap gap-3"
          :inert="busy || uploading || uploader?.hasFiles"
        >
          <button v-if="album.count" class="secondary" @click="describing = true">
            <EditorIcon name="PencilSquare" /> Описать фотографии
            <span v-if="status === 'success' && data?.missingAlt" class="muted">
              · {{ data.missingAlt }} без описания</span
            >
          </button>
          <button class="secondary" @click="form = 'new'">
            <EditorIcon name="Plus" /> Вложенный альбом
          </button>
          <button class="secondary" @click="form = 'edit'">
            <EditorIcon name="PencilSquare" /> Настройки альбома
          </button>
        </div>

        <form v-if="overview" class="flex flex-wrap gap-3" @submit.prevent>
          <label class="field min-w-0 grow basis-60"
            ><input
              type="search"
              maxlength="120"
              placeholder="Поиск по названию альбома"
              aria-label="Поиск по названию альбома"
              :value="q"
              @input="
                router.replace({
                  query: {
                    ...route.query,
                    page: undefined,
                    q: ($event.target as HTMLInputElement).value || undefined
                  }
                })
              "
          /></label>
          <label class="field"
            ><select
              aria-label="Сортировка альбомов"
              :value="sort"
              @change="
                router.replace({
                  query: {
                    ...route.query,
                    page: undefined,
                    sort: ($event.target as HTMLSelectElement).value
                  }
                })
              "
            >
              <option value="new">Сначала новые</option>
              <option value="old">Сначала старые</option>
              <option value="title">По названию</option>
              <option value="count">По числу фото</option>
            </select></label
          >
        </form>

        <AlbumGrid
          v-if="(overview || album) && albums"
          :albums
          :parent="albumId"
          :search="q"
          :sort="sort"
          :inert="busy || uploading"
        >
          <template #empty>
            <p v-if="overview" class="muted">
              {{ q ? 'Альбомы не найдены' : 'Создайте первый альбом' }}
            </p>
          </template>
        </AlbumGrid>

        <template v-if="!overview">
          <h2 v-if="album" class="text-xl font-semibold">Фотографии · {{ album.count }}</h2>
          <form
            class="flex min-w-0 flex-wrap gap-2"
            @submit.prevent="
              router.push({
                query: { ...route.query, q: search.trim() || undefined, page: undefined }
              })
            "
          >
            <label class="field min-w-0 grow"
              ><input
                v-model="search"
                type="search"
                maxlength="120"
                placeholder="Поиск по описанию"
                aria-label="Поиск по описанию" /></label
            ><button class="secondary">Найти</button>

            <NuxtLink
              v-if="q"
              class="secondary"
              :to="{ query: { ...route.query, q: undefined, page: undefined } }"
              >Сбросить</NuxtLink
            >
          </form>
          <p v-if="view === 'trash'" class="muted">
            Снимки можно восстановить. Файлы по прямым ссылкам остаются доступны.
          </p>

          <div
            v-if="selected.length"
            class="panel sticky top-2 z-10 flex flex-wrap items-center gap-3 p-3"
            :inert="busy || uploading"
          >
            <span>Выбрано {{ selected.length }}</span>

            <label class="field min-w-0"
              ><select v-model="destination" class="max-w-72" aria-label="Куда добавить">
                <option value="">Куда добавить</option>
                <option
                  v-for="a in options.filter((o) => o.id !== albumId)"
                  :key="a.id"
                  :value="a.id"
                >
                  {{ a.label }}
                </option>
              </select></label
            >

            <button class="action" :disabled="!destination" @click="addSelected">
              Добавить в альбом
            </button>
            <button v-if="album" class="secondary" @click="removing = true">
              Убрать из альбома
            </button>
            <button class="text-sm underline" @click="selected = []">Снять выделение</button>
          </div>

          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <p v-if="notice" role="status">{{ notice }}</p>

          <p v-if="status === 'error'" role="alert" class="error">
            Не удалось загрузить фотографии.
            <button class="underline" @click="refresh()">Повторить</button>
          </p>
          <p v-else-if="!data?.pagination" role="status">Загрузка…</p>
          <template v-else>
            <p v-if="!data.items.length" class="muted">Нет подходящих фотографий.</p>

            <PhotoGrid
              v-model="selected"
              :photos="data.items"
              :page="data.pagination.page"
              :total-pages="data.pagination.totalPages"
              :cover-id="album?.coverPhotoId"
              :trash="view === 'trash'"
              :loading-album
              :inert="busy || uploading || status === 'pending'"
              @preview="preview"
              @details="active = $event"
            />
          </template>
        </template>
      </template>
      <RemovePhotos
        v-if="removing && album"
        :id="album.id"
        :ids="selected"
        @close="removing = false"
        @removed="removed"
      />

      <ImportPhotos
        v-if="importing && album && albums"
        :albums
        :destination="album"
        @close="importing = false"
        @imported="imported"
      />

      <AlbumDescriptions v-if="describing && album" :album @close="closeDescriptions" />

      <PhotoDetails
        v-if="active"
        :photo="active"
        :album="album"
        @close="active = undefined"
        @saved="reload"
      />

      <AlbumForm
        v-if="form"
        :albums="albums ?? []"
        :album="form === 'edit' ? album : undefined"
        :parent="albumId"
        @close="form = undefined"
        @saved="savedAlbum"
      />
    </section>
  </div>
</template>

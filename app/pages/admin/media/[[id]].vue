<script setup lang="ts">
import EditorIcon from '~/features/editor/EditorIcon.vue';
import { slide, useGallery } from '~/entities/photo/gallery';
import { Photo } from '~/entities/photo';
import {
  AlbumDescriptions,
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
const sort = computed(() => route.query.sort || 'new');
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

const childCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const { parentId } of albums.value ?? []) {
    if (parentId) counts.set(parentId, (counts.get(parentId) ?? 0) + 1);
  }
  return counts;
});

const children = computed(() => {
  const term = q.value.trim().toLowerCase();
  return (albums.value ?? [])
    .filter(
      (a) =>
        a.parentId === (albumId.value || null) &&
        (!overview.value || a.title.toLowerCase().includes(term))
    )
    .sort((a, b) => {
      const title = a.title.localeCompare(b.title, 'ru', { numeric: true });
      if (sort.value === 'title') return title;
      if (sort.value === 'count') return b.count - a.count || title;

      return (sort.value === 'old' ? 1 : -1) * a.createdAt.localeCompare(b.createdAt) || title;
    });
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

async function savedAlbum(id: string) {
  form.value = undefined;
  await openAlbum(id);
  await reload();
}

async function batch(
  type: 'add' | 'remove',
  ids = selected.value,
  id = type === 'add' ? destination.value : albumId.value
) {
  if (!id || !ids.length) return;
  busy.value = true;
  error.value = notice.value = '';
  try {
    if (type === 'remove') {
      const { snapshot, children } = await $fetch('/api/admin/albums/removal', {
        method: 'POST',
        headers: { 'X-Editor': 'sakalou' },
        body: { id, ids }
      });
      const nested = children.map((name) => `«${name}»`).join(', ');
      const message = nested
        ? `Убрать выбранные снимки из альбома «${album.value?.title}» и вложенных альбомов (${nested})?`
        : `Убрать выбранные снимки из альбома «${album.value?.title}»?`;
      const details =
        'Подписи и обложки с этими снимками будут сняты в указанных альбомах. Файлы, статьи и другие альбомы сохранятся.';
      if (!(await ask(`${message} ${details}`, 'Убрать'))) return;

      await writeAlbum({ type, id, ids, snapshot });
    } else {
      await writeAlbum({ type, id, ids });
    }
    await reload();
    notice.value =
      type === 'add' ? 'Фотографии добавлены в альбом.' : 'Фотографии убраны из альбома.';
  } catch (e) {
    error.value = mediaError(e);
  } finally {
    busy.value = false;
  }
}

function canLeave() {
  if (uploading.value || busy.value) return false;

  return (
    !uploader.value?.hasFiles ||
    ask('Покинуть альбом? Очередь загрузки будет очищена.', 'Покинуть альбом')
  );
}

onBeforeRouteUpdate((to) => {
  if (uploading.value) return false;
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
        />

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

        <ul
          v-if="(overview || album) && children.length"
          class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          :inert="busy || uploading"
        >
          <li v-for="child in children" :key="child.id" class="min-w-0">
            <NuxtLink
              :to="albumPath(child.id)"
              class="relative block aspect-4/3 overflow-hidden bg-neutral-100 text-neutral-950 hover:opacity-90 dark:bg-neutral-800"
            >
              <Photo
                v-if="child.cover"
                :photo="child.cover"
                alt=""
                fit="cover"
                class="absolute inset-0 h-full!"
                sizes="(max-width:639px) 95vw, (max-width:1023px) 48vw, (max-width:1279px) 32vw, 340px"
              />
              <EditorIcon
                v-else
                name="Folder"
                class="absolute top-1/3 left-1/2 size-12 -translate-x-1/2 text-neutral-400"
              />
              <span class="absolute bottom-0 left-0 max-w-full p-3 text-base lg:text-lg">
                <span
                  class="flex w-fit items-center gap-1 bg-white/90 px-1.5 py-0.5 text-sm tabular-nums"
                >
                  <template v-if="childCounts.has(child.id)">
                    <EditorIcon name="Album" class="size-4" />
                    <span class="sr-only">Вложенных альбомов</span>
                    {{ childCounts.get(child.id) }}
                    <span aria-hidden="true" class="mx-1 h-3 border-l border-neutral-400" />
                  </template>
                  <EditorIcon name="Photo" class="size-4" />
                  <span class="sr-only">Фотографий</span>
                  {{ child.count }}
                </span>
                <span
                  class="bg-white/90 box-decoration-clone px-1 py-0.5 font-raleway font-semibold wrap-anywhere"
                  >{{ child.title }}</span
                >
              </span>
            </NuxtLink>
          </li>
        </ul>
        <p v-else-if="overview" class="muted">
          {{ q ? 'Альбомы не найдены' : 'Создайте первый альбом' }}
        </p>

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

            <button class="action" :disabled="!destination" @click="batch('add')">
              Добавить в альбом
            </button>
            <button v-if="album" class="secondary" @click="batch('remove')">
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

            <UiPaginatedGrid
              :page="data.pagination.page"
              :total-pages="data.pagination.totalPages"
              label="Страницы фотографий"
              grid-class="grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
              :inert="busy || uploading || status === 'pending'"
            >
              <li
                v-for="(photo, index) in data.items"
                :key="photo.id"
                class="group relative min-w-0"
              >
                <button
                  class="block w-full text-left"
                  :aria-label="photo.alt || 'Посмотреть фотографию без описания'"
                  :disabled="loadingAlbum"
                  @click="preview(index)"
                >
                  <Photo
                    :photo="photo"
                    sizes="(max-width:600px) 45vw,220px"
                    fit="cover"
                    class="aspect-4/3 overflow-hidden group-hover:opacity-90"
                  />
                </button>

                <button
                  :class="{ 'photo-control': photo.alt.trim() }"
                  :title="photo.alt.trim() ? 'Свойства' : 'Добавить описание'"
                  class="absolute top-0 right-0 grid size-9 place-items-center bg-black/70 text-white"
                  :aria-label="'Свойства ' + (photo.alt || 'фотографии без описания')"
                  @click="active = photo"
                >
                  <EditorIcon
                    :name="photo.alt.trim() ? 'InformationCircle' : 'ExclamationTriangle'"
                  />
                </button>
                <input
                  v-if="view !== 'trash'"
                  v-model="selected"
                  type="checkbox"
                  :class="{ 'photo-control': !selected.length }"
                  class="absolute top-2 left-2 size-5 cursor-pointer accent-(--accent)"
                  :aria-label="'Выбрать ' + (photo.alt || 'фотографию без описания')"
                  :value="photo.id"
                  :disabled="selected.length >= 500 && !selected.includes(photo.id)"
                />

                <span
                  v-if="album?.coverPhotoId === photo.id"
                  class="pointer-events-none absolute bottom-0 left-0 bg-black/70 px-2 py-1 text-xs text-white"
                  >Обложка</span
                >
              </li>
            </UiPaginatedGrid>
          </template>
        </template>
      </template>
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

<style scoped>
@media (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
  .group:not(:hover):not(:focus-within) .photo-control {
    opacity: 0;
  }
}
</style>

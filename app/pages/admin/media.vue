<script setup lang="ts">
import { slide, useGallery, type Slide } from '~/entities/photo/gallery';
import { Photo } from '~/entities/photo';
import {
  UploadPhotos,
  AlbumForm,
  PhotoDetails,
  albumOptions,
  mediaError,
  writeAlbum
} from '~/features/media';
import type { PublicPhoto } from '#shared/types/photo';

definePageMeta({ layout: 'admin' });

const route = useRoute();
const router = useRouter();

const views = { all: 'Все фото', unused: 'Не используются', trash: 'Корзина' };

const view = computed(() =>
  route.query.view === 'trash' || route.query.view === 'unused' ? route.query.view : 'all'
);

const albumId = computed(() =>
  view.value === 'all' && typeof route.query.album === 'string' ? route.query.album : ''
);

const page = computed(() =>
  Math.min(400000, Math.max(1, Math.floor(Number(route.query.page) || 1)))
);

const q = computed(() => (typeof route.query.q === 'string' ? route.query.q.slice(0, 120) : ''));

const search = ref(q.value);

watch(q, (v) => (search.value = v));

const {
  data: albums,
  refresh: refreshAlbums,
  error: albumsError
} = await useFetch('/api/admin/albums', { server: false });

const options = computed(() => albumOptions(albums.value ?? []));
const album = computed(() => albums.value?.find((a) => a.id === albumId.value));

const query = computed(() => ({
  album: albumId.value,
  q: q.value,
  offset: (page.value - 1) * 24,
  view: view.value
}));

const { data, status, refresh } = await useFetch('/api/admin/photos', { server: false, query });

const active = ref<PublicPhoto>();
const form = ref<'new' | 'edit'>();
const selected = ref<string[]>([]);
const destination = ref('');
const busy = ref(false);
const uploading = ref(false);
const notice = ref('');
const error = ref('');

watch([albumId, view, q], () => {
  selected.value = [];
  destination.value = '';
  notice.value = '';
  error.value = '';
});

const openGallery = useGallery();

const loadingAlbum = ref(false);

async function showAlbum() {
  const id = albumId.value;
  if (!id || loadingAlbum.value) return;
  loadingAlbum.value = true;
  error.value = '';
  try {
    const pictures: Slide[] = [];
    let more = true;
    while (more) {
      const result = await $fetch('/api/admin/photos', {
        query: { album: id, offset: pictures.length, limit: 240 }
      });
      if (id !== albumId.value) return;
      pictures.push(...result.items.map((p) => slide(p, p.caption ?? undefined)));
      more = result.more && result.items.length > 0;
    }
    await openGallery(pictures);
  } catch {
    error.value = 'Не удалось открыть альбом.';
  } finally {
    loadingAlbum.value = false;
  }
}

function openAlbum(id: string) {
  return router.push({ path: '/admin/media', query: { album: id || undefined } });
}

async function reload() {
  selected.value = [];
  active.value = undefined;
  await Promise.all([refreshAlbums(), refresh()]);
  if (!data.value?.items.length && page.value > 1)
    await router.replace({ query: { ...route.query, page: page.value - 1 } });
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
  if (
    type === 'remove' &&
    !confirm('Убрать выбранные снимки и их подписи из альбома? Фотографии останутся в медиатеке.')
  )
    return;
  busy.value = true;
  error.value = notice.value = '';
  try {
    await writeAlbum({ type, id, ids });
    selected.value = [];
    await reload();
    notice.value =
      type === 'add' ? 'Фотографии добавлены в альбом.' : 'Фотографии убраны из альбома.';
  } catch (e) {
    error.value = mediaError(e);
  } finally {
    busy.value = false;
  }
}

async function uploaded(ids: string[]) {
  const id = albumId.value;
  await openAlbum(id);
  if (id) {
    await batch('add', ids, id);
    if (error.value) {
      error.value = 'Фото загружены в медиатеку. Не удалось добавить их в альбом. ' + error.value;
      await reload();
    }
  } else await reload();
}

onBeforeRouteLeave(() => !uploading.value);
</script>

<template>
  <div class="space-y-5">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="font-raleway text-3xl font-bold md:text-4xl">Медиатека</h1>
      <button class="secondary" :disabled="uploading || !!albumsError" @click="form = 'new'">
        ＋ Новый альбом
      </button>
    </header>

    <div class="flex flex-wrap items-center gap-4" :inert="busy || uploading">
      <NuxtLink
        v-for="(label, key) in views"
        :key="key"
        class="border-b-2 py-2 text-sm font-medium"
        :class="
          !albumId && key === view
            ? 'border-(--accent) text-(--accent)'
            : 'border-transparent text-gray-600 dark:text-neutral-400'
        "
        :to="{ path: '/admin/media', query: { view: key === 'all' ? undefined : key } }"
        >{{ label }}</NuxtLink
      >

      <label class="field min-w-0 grow"
        ><select
          aria-label="Альбом"
          :value="albumId"
          @change="openAlbum(($event.target as HTMLSelectElement).value)"
        >
          <option value="">Выбрать альбом</option>
          <option v-for="a in options" :key="a.id" :value="a.id">{{ a.label }}</option>
        </select></label
      >

      <form
        class="flex min-w-0 grow gap-2"
        @submit.prevent="
          router.push({ query: { ...route.query, q: search.trim() || undefined, page: undefined } })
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
    </div>

    <p v-if="albumsError" role="alert" class="error">
      Не удалось загрузить альбомы.
      <button class="underline" @click="refreshAlbums()">Повторить</button>
    </p>

    <div v-if="album" class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-xl font-semibold">{{ album.title }} · {{ album.count }}</h2>
        <p class="muted">{{ album.description }}</p>
      </div>

      <button class="secondary" :disabled="!album.count || loadingAlbum" @click="showAlbum">
        {{ loadingAlbum ? 'Загружаю…' : 'Смотреть альбом' }}
      </button>
      <button class="secondary" :disabled="uploading" @click="form = 'edit'">
        Настройки альбома
      </button>
    </div>

    <p v-if="album" class="muted">Новые снимки добавятся в конец этого альбома.</p>

    <UploadPhotos
      v-show="view === 'all' && (!albumId || album)"
      v-model:busy="uploading"
      :inert="busy"
      @uploaded="uploaded"
    />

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
          <option v-for="a in options.filter((o) => o.id !== albumId)" :key="a.id" :value="a.id">
            {{ a.label }}
          </option>
        </select></label
      >

      <button class="action" :disabled="!destination" @click="batch('add')">
        Добавить в альбом
      </button>
      <button v-if="album" class="secondary" @click="batch('remove')">Убрать из альбома</button>
      <button class="text-sm underline" @click="selected = []">Снять выделение</button>
    </div>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>

    <p v-if="status === 'error'" role="alert" class="error">
      Не удалось загрузить фотографии.
      <button class="underline" @click="refresh()">Повторить</button>
    </p>
    <p v-else-if="status !== 'success'" role="status">Загрузка…</p>
    <template v-else-if="data">
      <p v-if="!data.items.length" class="muted">Нет подходящих фотографий.</p>

      <div
        class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
        :inert="busy || uploading"
      >
        <div v-for="photo in data.items" :key="photo.id" class="relative min-w-0">
          <button class="group w-full text-left" @click="active = photo">
            <Photo
              :photo="photo"
              sizes="(max-width:600px) 45vw,220px"
              fit="cover"
              class="aspect-4/3 overflow-hidden group-hover:opacity-90"
            />

            <span class="mt-2 block truncate text-sm">{{ photo.alt }}</span>
          </button>

          <input
            v-if="view !== 'trash'"
            v-model="selected"
            type="checkbox"
            class="absolute top-2 left-2 size-5 cursor-pointer accent-(--accent)"
            :aria-label="'Выбрать ' + photo.alt"
            :value="photo.id"
            :disabled="selected.length >= 500 && !selected.includes(photo.id)"
          />

          <span
            v-if="album?.coverPhotoId === photo.id"
            class="pointer-events-none absolute top-2 right-2 rounded bg-black/70 px-2 py-1 text-xs text-white"
            >Обложка</span
          >
        </div>
      </div>

      <nav
        v-if="page > 1 || data.more"
        class="flex items-center justify-center gap-4"
        aria-label="Страницы"
        :inert="busy || uploading"
      >
        <NuxtLink
          v-if="page > 1"
          class="secondary"
          :to="{ query: { ...route.query, page: page - 1 } }"
          >← Назад</NuxtLink
        >

        <span>{{ page }}</span>

        <NuxtLink
          v-if="data.more"
          class="secondary"
          :to="{ query: { ...route.query, page: page + 1 } }"
          >Далее →</NuxtLink
        >
      </nav>
    </template>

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
  </div>
</template>

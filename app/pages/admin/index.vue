<script setup lang="ts">
import { Photo } from '~/entities/photo';

definePageMeta({ layout: 'admin' });

const route = useRoute();
const router = useRouter();
const listPath = useState('admin-list-path', () => '/admin');

onBeforeRouteLeave((_to, from) => {
  listPath.value = from.fullPath;
});

const {
  data: posts,
  error,
  status,
  refresh
} = await useFetch('/api/admin/posts', { server: false });

const tabs = {
  all: 'Все',
  draft: 'Черновики',
  published: 'На сайте',
  unpublished: 'Снято с публикации',
  changed: 'Есть изменения'
};

function filter(key: string, fallback: string, allowed?: readonly string[]) {
  return computed({
    get() {
      const value = route.query[key];
      return typeof value === 'string' && (!allowed || allowed.includes(value)) ? value : fallback;
    },
    set(value: string) {
      void router.replace({
        query: { ...route.query, [key]: value === fallback ? undefined : value }
      });
    }
  });
}

const tab = filter('status', 'all', Object.keys(tabs));
const category = filter('category', 'all', CATEGORIES);
const sorts = ['updated', 'newest', 'oldest'];
const sort = filter('sort', 'updated', sorts);
const preferencesKey = 'sakalou:admin-posts';

onMounted(async () => {
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? '{}');
    const params = { ...route.query };
    if (params.category === undefined && isCategory(saved?.category))
      params.category = saved.category;
    if (params.sort === undefined && sorts.includes(saved?.sort) && saved.sort !== 'updated')
      params.sort = saved.sort;
    await router.replace({ query: params, hash: route.hash });
  } catch {
    // Если хранилище недоступно, фильтры по-прежнему работают через URL.
  }
});

watch([category, sort], ([category, sort]) => {
  if (route.path !== '/admin') return;
  try {
    localStorage.setItem(preferencesKey, JSON.stringify({ category, sort }));
  } catch {
    // Настройки останутся в URL.
  }
});

const query = filter('q', '');

const matches = computed(() => {
  const search = query.value.trim().toLowerCase();
  return (posts.value ?? []).filter(
    (p) =>
      (category.value === 'all' || p.category === category.value) &&
      p.title.toLowerCase().includes(search)
  );
});

function hasChanges(p: { status: string; hasDraft: boolean }) {
  return p.hasDraft && p.status !== 'draft';
}

const counts = computed(() => {
  const all = matches.value.length;
  const draft = matches.value.filter((p) => p.status === 'draft').length;
  const unpublished = matches.value.filter((p) => p.status === 'unpublished').length;
  const changed = matches.value.filter(hasChanges).length;
  return { all, draft, unpublished, changed, published: all - draft - unpublished };
});

const rows = computed(() =>
  matches.value
    .filter(
      (p) =>
        tab.value === 'all' || p.status === tab.value || (tab.value === 'changed' && hasChanges(p))
    )
    .sort((a, b) => {
      if (sort.value === 'updated') return b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id;
      return (a.date.localeCompare(b.date) || a.id - b.id) * (sort.value === 'oldest' ? 1 : -1);
    })
);

const deleting = ref<number>();
const failure = ref('');
const notice = ref('');

async function removeDraft(post: (typeof rows.value)[number]) {
  if (deleting.value || post.status !== 'draft' || !post.editorRevision) return;
  if (
    !window.confirm(`Удалить черновик «${post.title}» навсегда? Фотографии останутся в медиатеке.`)
  )
    return;
  deleting.value = post.id;
  failure.value = notice.value = '';
  try {
    const deleted = await $fetch(`/api/admin/posts/${post.id}`, {
      method: 'DELETE',
      retry: 0,
      headers: { 'X-Editor': 'sakalou', 'X-Editor-Revision': post.editorRevision }
    });
    if (deleted?.id !== post.id) throw Error();
    posts.value = posts.value?.filter((p) => p.id !== post.id);
    notice.value = `Черновик «${post.title}» удалён.`;
  } catch (e) {
    if ((e as { statusCode?: number }).statusCode === 409) {
      failure.value =
        'Черновик изменён, опубликован или уже удалён. Проверьте актуальную версию в списке.';
      await refresh();
    } else failure.value = 'Не удалось подтвердить удаление. Обновите страницу и проверьте список.';
  } finally {
    deleting.value = undefined;
  }
}
</script>

<template>
  <div>
    <div class="mb-7 flex flex-wrap items-center justify-between gap-4">
      <h1 class="font-raleway text-3xl font-bold md:text-4xl">Публикации</h1>
      <NuxtLink class="action" to="/admin/new"
        ><span aria-hidden="true">＋</span> Новая запись</NuxtLink
      >
    </div>

    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="field min-w-0 grow"
        >Поиск по названию<input v-model="query" type="search"
      /></label>

      <label class="field"
        >Раздел<select v-model="category">
          <option value="all">Все разделы</option>
          <option v-for="(label, key) in CATEGORY_NAMES" :key="key" :value="key">
            {{ label }}
          </option>
        </select></label
      >

      <label class="field"
        >Сортировка<select v-model="sort">
          <option value="updated">Недавно изменённые</option>
          <option value="newest">Сначала новые по дате</option>
          <option value="oldest">Сначала старые по дате</option>
        </select></label
      >

      <NuxtLink
        v-if="query || category !== 'all' || tab !== 'all' || sort !== 'updated'"
        class="secondary"
        to="/admin"
        replace
        >Сбросить</NuxtLink
      >
    </div>

    <div class="mb-4 flex flex-wrap gap-4 text-sm sm:gap-6">
      <button
        v-for="(label, key) in tabs"
        :key="key"
        class="border-b-2 py-2 font-medium"
        :class="
          tab === key
            ? 'border-(--accent) text-(--accent)'
            : 'border-transparent text-gray-500 dark:text-neutral-400'
        "
        :aria-pressed="tab === key"
        @click="tab = key"
      >
        {{ label }} <span v-if="posts" class="ml-1 text-xs">{{ counts[key] }}</span>
      </button>
    </div>

    <p v-if="notice" role="status" class="mb-4">{{ notice }}</p>
    <p v-if="failure" role="alert" class="error mb-4">{{ failure }}</p>
    <div v-if="error" class="error" role="alert">
      Не удалось загрузить записи. <button class="secondary" @click="refresh()">Повторить</button>
    </div>
    <p v-else-if="status !== 'success'" role="status">Загрузка…</p>
    <div v-else class="panel divide-y divide-(--line)">
      <p v-if="!rows.length" class="muted p-8">Нет подходящих записей</p>

      <div
        v-for="p in rows"
        :key="p.id"
        class="flex flex-wrap items-center gap-2 px-4 py-4 hover:bg-neutral-50 sm:px-6 dark:hover:bg-neutral-700"
      >
        <NuxtLink
          :to="{ path: '/admin/new', query: { draft: p.id } }"
          class="flex min-w-0 grow basis-60 items-center gap-3 sm:gap-6"
        >
          <Photo
            v-if="p.coverPhoto"
            :photo="p.coverPhoto"
            sizes="96px"
            fit="cover"
            alt=""
            class="aspect-4/3 w-16 shrink-0 overflow-hidden rounded-lg sm:w-24"
          />
          <span
            v-else
            aria-hidden="true"
            class="grid aspect-4/3 w-16 shrink-0 place-items-center rounded-lg bg-neutral-100 text-xl text-neutral-500 sm:w-24 dark:bg-neutral-800"
            >✎</span
          >

          <div class="min-w-0 grow">
            <div class="font-medium wrap-anywhere sm:text-lg">{{ p.title }}</div>

            <div class="muted mt-1">
              {{ CATEGORY_NAMES[p.category] }} · {{ formatDate(p.date)
              }}<span v-if="sort === 'updated'"> · Изменено {{ formatDate(p.updatedAt) }}</span>
            </div>

            <span v-if="p.status === 'draft'" class="text-sm text-amber-900 dark:text-amber-300"
              >Черновик</span
            >
            <span v-else class="text-sm text-(--accent)"
              >{{ tabs[p.status]
              }}<span v-if="p.hasDraft"> · Есть неопубликованные изменения</span></span
            >
          </div>
        </NuxtLink>

        <NuxtLink
          v-if="p.status === 'published'"
          :to="'/' + p.category + '/' + p.slug"
          target="_blank"
          class="ml-auto text-sm text-(--accent)"
          >Открыть на сайте ↗</NuxtLink
        >

        <button
          v-if="p.status === 'draft'"
          class="ml-auto p-2 text-sm text-(--error) hover:underline"
          :aria-label="'Удалить черновик «' + p.title + '»'"
          :disabled="!!deleting"
          @click="removeDraft(p)"
        >
          {{ deleting === p.id ? 'Удаление…' : 'Удалить' }}
        </button>
      </div>
    </div>
  </div>
</template>

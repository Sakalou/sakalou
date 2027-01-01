<script setup lang="ts">
import EditorIcon from '~/features/editor/EditorIcon.vue';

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
const category = computed(() =>
  isCategory(route.query.category) ? route.query.category : 'rides'
);
const sorts = ['updated', 'newest', 'oldest'];
const sort = filter('sort', 'updated', sorts);
const preferencesKey = 'sakalou:admin-posts';

onMounted(async () => {
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? '{}');
    const params = { ...route.query };
    if (params.category === undefined)
      params.category = isCategory(saved?.category) ? saved.category : 'rides';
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
      p.category === category.value &&
      (p.title.toLowerCase().includes(search) || p.slug.toLowerCase().includes(search))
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

type Entry = (typeof rows.value)[number];

function badge(post: Entry) {
  if (post.status === 'draft') return { icon: 'PencilSquare', label: 'Черновик' } as const;
  if (post.status === 'unpublished')
    return { icon: 'ArchiveBox', label: 'Снято с публикации' } as const;
  if (post.hasDraft)
    return { icon: 'FloppyDisk', label: 'Есть неопубликованные изменения' } as const;
}

const cards = computed(() => rows.value.map((post) => ({ ...post, badge: badge(post) })));
</script>

<template>
  <div>
    <div class="mb-5 flex flex-wrap items-center justify-between gap-4">
      <h1 class="sr-only">Публикации</h1>
      <nav
        aria-label="Раздел публикаций"
        class="flex gap-5 font-raleway text-2xl font-bold md:gap-8 md:text-4xl"
      >
        <NuxtLink
          v-for="key in CATEGORIES"
          :key="key"
          :to="{ path: '/admin', query: { ...route.query, category: key } }"
          :aria-current="category === key ? 'page' : undefined"
          :class="category === key ? '' : 'text-(--muted) underline-offset-4 hover:underline'"
        >
          {{ CATEGORY_NAMES[key] }}
        </NuxtLink>
      </nav>

      <NuxtLink class="action" :to="{ path: '/admin/new', query: { category } }">
        <EditorIcon name="Plus" /> Новая запись
      </NuxtLink>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <label class="field min-w-0 grow basis-60">
        <input
          v-model="query"
          type="search"
          aria-label="Поиск по названию или адресу"
          placeholder="Поиск по названию или адресу"
        />
      </label>

      <label class="field">
        <select v-model="sort" aria-label="Сортировка">
          <option value="updated">Недавно изменённые</option>
          <option value="newest">Сначала новые по дате</option>
          <option value="oldest">Сначала старые по дате</option>
        </select>
      </label>

      <NuxtLink
        v-if="query || tab !== 'all' || sort !== 'updated'"
        class="secondary"
        :to="{ path: '/admin', query: { category } }"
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

    <div v-if="error" class="error" role="alert">
      Не удалось загрузить записи. <button class="secondary" @click="refresh()">Повторить</button>
    </div>
    <p v-else-if="status !== 'success'" role="status">Загрузка…</p>
    <p v-else-if="!cards.length" class="muted py-8">Нет подходящих записей</p>

    <PostGrid v-else v-slot="{ post, index }" :posts="cards" wide>
      <PostCard
        :post
        :edit-id="post.id"
        :published="post.status === 'published'"
        sizes="(min-width: 1440px) 336px, (min-width: 1280px) calc((100vw - 96px) / 4), (min-width: 1024px) calc((100vw - 80px) / 3), (min-width: 768px) calc((100vw - 64px) / 2), (min-width: 640px) calc((100vw - 48px) / 2), calc(100vw - 32px)"
        :priority="!index"
        :eager="index < 4"
      >
        <span
          v-if="post.badge"
          role="img"
          :aria-label="post.badge.label"
          :title="post.badge.label"
          class="absolute top-0 left-0 grid size-8 place-items-center bg-black/70 text-white"
        >
          <EditorIcon :name="post.badge.icon" />
        </span>
      </PostCard>
    </PostGrid>
  </div>
</template>

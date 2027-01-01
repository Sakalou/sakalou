<script setup lang="ts">
import { getMarkRange, type Editor } from '@tiptap/core';
import { isArticleLink } from '#shared/content/link';

const props = defineProps<{ editor: Editor }>();
const emit = defineEmits<{ close: [] }>();

const dialog = useTemplateRef('dialog');

const { doc, selection, schema } = props.editor.state;
const mark = schema.marks.link!;
const range = getMarkRange(selection.$from, mark);
const existing = range && selection.to <= range.to ? range : undefined;
const { from, to } = existing ?? selection;
const original = doc.textBetween(from, to);
const attrs = existing ? mark.isInSet(doc.resolve(from).nodeAfter?.marks ?? [])?.attrs : undefined;

const href = ref<string>(attrs?.href ?? '');
const newTab = ref(!existing || attrs?.target === '_blank');
const label = ref(original);

const valid = computed(() => isArticleLink(href.value.trim()));

const searching = ref(false);
const query = ref('');

const {
  data: posts,
  status,
  execute
} = useFetch('/api/posts', {
  immediate: false,
  server: false,
  transform: (rows) =>
    (Array.isArray(rows) ? rows : rows.items).map(({ title, category, slug }) => ({
      title,
      path: '/' + category + '/' + slug
    }))
});

const matches = computed(() =>
  (posts.value ?? []).filter((post) =>
    (post.title + ' ' + post.path).toLowerCase().includes(query.value.trim().toLowerCase())
  )
);

function toggleSearch() {
  searching.value = !searching.value;
  if (searching.value && !posts.value) void execute();
}

function choose(post: { title: string; path: string }) {
  href.value = post.path;
  if (!label.value.trim()) label.value = post.title;
  searching.value = false;
}

onMounted(() => dialog.value?.showModal());

function apply(remove = false) {
  if (!remove && !valid.value) return;
  const url = href.value.trim();
  const text = label.value.trim() ? label.value : url;
  const chain = props.editor.chain().setTextSelection({ from, to });
  if (remove) chain.unsetLink();
  else {
    if (text !== original) {
      chain
        .command(({ tr }) => {
          tr.insertText(text, from, to);
          return true;
        })
        .setTextSelection({ from, to: from + text.length });
    }
    chain.setLink({ href: url, target: newTab.value ? '_blank' : null });
  }
  chain.setTextSelection(remove ? to : from + text.length).run();
  dialog.value?.close();
}
</script>

<template>
  <dialog
    ref="dialog"
    aria-label="Ссылка"
    class="m-auto w-[min(32rem,92vw)] rounded-xl p-5 backdrop:bg-black/40"
    @close="emit('close')"
  >
    <form class="grid grid-cols-1 gap-4" @submit.prevent="apply()">
      <h2 class="text-lg font-semibold">{{ existing ? 'Изменить ссылку' : 'Добавить ссылку' }}</h2>

      <label class="field"
        >Адрес ссылки
        <input
          v-model="href"
          autofocus
          required
          inputmode="url"
          autocomplete="off"
          placeholder="https:// или /rides/…"
          @focus="($event.target as HTMLInputElement).select()"
        />

        <span v-if="href && !valid" role="alert" class="error"
          >Укажите полный адрес с https:// или http:// либо путь /rides/… или /blog/…</span
        >
      </label>

      <div>
        <button
          type="button"
          class="text-sm text-sky-600 underline dark:text-sky-300"
          :aria-expanded="searching"
          @click="toggleSearch"
        >
          {{ searching ? 'Скрыть статьи' : 'Выбрать статью сайта' }}
        </button>

        <div v-if="searching" class="mt-2 grid gap-2">
          <label class="field"
            ><input
              v-model="query"
              type="search"
              aria-label="Поиск статьи"
              placeholder="Название или адрес статьи"
              @keydown.enter.prevent
          /></label>

          <p v-if="status === 'pending'" class="muted">Загрузка…</p>
          <p v-else-if="status === 'error'" class="error">
            Не удалось загрузить статьи. Можно ввести адрес вручную.
          </p>
          <p v-else-if="!matches.length" class="muted">Статьи не найдены</p>
          <div v-else class="max-h-[28svh] overflow-y-auto">
            <button
              v-for="post in matches"
              :key="post.path"
              type="button"
              class="block w-full rounded p-2 text-left text-sm break-words hover:bg-neutral-100 dark:hover:bg-neutral-700"
              @click="choose(post)"
            >
              {{ post.title
              }}<span class="block text-xs text-neutral-500 dark:text-neutral-400">{{
                post.path
              }}</span>
            </button>
          </div>
        </div>
      </div>

      <label class="field"
        >Текст ссылки
        <input v-model="label" placeholder="Если пусто, вставится адрес" />
      </label>

      <label class="flex items-center gap-2 text-sm">
        <input v-model="newTab" type="checkbox" />Открывать в новой вкладке
      </label>

      <div class="flex flex-wrap items-center justify-end gap-3">
        <button
          v-if="existing"
          class="mr-auto text-sm text-(--error)"
          type="button"
          @click="apply(true)"
        >
          Убрать ссылку
        </button>

        <button type="button" class="secondary" @click="dialog?.close()">Отмена</button>
        <button class="action" :disabled="!valid">
          {{ existing ? 'Применить' : 'Вставить ссылку' }}
        </button>
      </div>
    </form>
  </dialog>
</template>

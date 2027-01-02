<script setup lang="ts">
import { EditorContent, useEditor, VueNodeViewRenderer } from '@tiptap/vue-3';
import { Plugin, AllSelection } from '@tiptap/pm/state';
import { Mark, Extension, Node as TiptapNode, type JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

import { Photo } from '~/entities/photo';
import { photoIds, publicationError, type ArticleForm } from '#shared/admin/article';
import type { PhotoMap, PublicPhoto } from '#shared/types/photo';
import type { Doc } from '#shared/content/doc';
import { youtubeId } from '#shared/content/youtube';
import { isArticleLink } from '#shared/content/link';
import { totals, type EditorTrack } from '#shared/admin/tracks';

import ArticlePreview from './ArticlePreview.vue';
import EditorIcon from './EditorIcon.vue';
import { useEditorPanel } from './useEditorPanel';
import { addsDuplicate, insertPhoto } from './photoInsertion';
import { clipboardProps } from './clipboard';
import LinkDialog from './LinkDialog.vue';
import EditorYoutube from './EditorYoutube.vue';
import YoutubeDialog from './YoutubeDialog.vue';
import EditorPhoto from './EditorPhoto.vue';
import { useAutosave } from './useAutosave';
import MediaPicker, { type AlbumPosition } from './MediaPicker.vue';
import TrackLinks from './TrackLinks.vue';
import TrackImport from '../track-import/TrackImport.vue';

const ask = useConfirmation();
const route = useRoute();
const router = useRouter();
const newArticle = !route.query.draft;
const previousList = useState('admin-list-path', () => '');

const trackFiles = shallowRef<EditorTrack[]>([]);
const importing = ref(false);
const dateEdited = ref(false);

const form = reactive<ArticleForm>({
  category: isCategory(route.query.category) ? route.query.category : 'blog',
  slug: '',
  title: '',
  description: '',
  date: new Date().toISOString().slice(0, 10),
  trackLinks: [],
  trackIds: [],
  trackOverrides: {},
  seoTitle: '',
  seoDescription: '',
  socialTitle: '',
  socialDescription: '',
  coverPhotoId: null,
  showPhotoLocations: true,
  body: { type: 'doc', content: [{ type: 'paragraph' }] }
});

const listPath = computed(() => {
  const section = `/admin/${form.category}`;
  return previousList.value.split(/[?#]/)[0] === section ? previousList.value : section;
});

const crumbs = computed(() => [
  { label: CATEGORY_NAMES[form.category], to: listPath.value },
  { label: form.title.trim() || (form.id ? 'Без названия' : 'Новая запись') }
]);

function updateTracks(files: EditorTrack[]) {
  trackFiles.value = files;
  form.trackIds = files.map((f) => f.id);
}

// Боковая панель и медиатека
const { tabs, tab, collapsed, width, desktop, resize, openPanel, startResize, dragResize } =
  useEditorPanel();

const photos = reactive<PhotoMap>({});
const picker = ref<'cover' | 'body'>();
const showPhotos = ref(false);

let dragging: PublicPhoto | undefined;

function rememberPickerAlbum(album: string) {
  if (!showPhotos.value) lastAlbum.value = album;
}

function openPhotos() {
  if (desktop.value) openPanel('photos');
  else picker.value = 'body';
}

const insertedPhotos = computed(() => new Set(photoIds(form.body)));

// Настройка редактора не входит в форму и не запускает автосохранение.
const lastAlbum = ref('');
const positions = shallowRef<Record<string, AlbumPosition>>({});

function rememberPosition(album: string, position: AlbumPosition) {
  positions.value = { ...positions.value, [album]: position };
}

watch([positions, () => form.id], ([value, id]) => {
  if (!id || !Object.keys(value).length) return;
  try {
    localStorage.setItem(albumKey(id) + ':positions', JSON.stringify(value));
  } catch {
    // Если браузер запретил запись, позиции остаются в памяти.
  }
});

function albumKey(id: number) {
  return 'sakalou:editor:album:' + id;
}

watch([lastAlbum, () => form.id], ([album, id]) => {
  if (!id) return;
  try {
    if (album) localStorage.setItem(albumKey(id), album);
    else localStorage.removeItem(albumKey(id));
  } catch {
    // При недоступном хранилище выбор остаётся в памяти редактора.
  }
});

const cover = computed(() => (form.coverPhotoId ? photos[form.coverPhotoId] : undefined));

const preview = ref(false);

const menu = useTemplateRef<HTMLDetailsElement>('menu');

function closeMenu(event?: Event) {
  if (!menu.value?.open || (event?.target instanceof Node && menu.value.contains(event.target)))
    return;
  menu.value.open = false;
  if (!event) menu.value.querySelector('summary')?.focus();
}

onMounted(() => {
  document.addEventListener('pointerdown', closeMenu);
  document.addEventListener('focusin', closeMenu);
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeMenu);
  document.removeEventListener('focusin', closeMenu);
});

// Состояние публикации и автосохранение
const busy = ref(false);
const ready = ref(!route.query.draft);

watchEffect(() => {
  if (ready.value && desktop.value && !collapsed.value && tab.value === 'photos')
    showPhotos.value = true;
});

const status = ref<'published' | 'unpublished' | 'draft'>('draft');
const hasDraft = ref(false);
const hasPrevious = ref(false);

const locked = computed(() => status.value !== 'draft');

const confirmations = {
  discard: 'Удалить сохранённые правки? Последняя публикация и её история сохранятся.',
  restore: 'Скопировать предыдущую публикацию в черновик? На сайте ничего не изменится.',
  unpublish:
    'Снять статью с публикации? Она станет недоступна по ссылке. Текст и черновик сохранятся.',
  republish: 'Вернуть на сайт последнюю опубликованную версию без правок из черновика?'
};

async function change(action: keyof typeof confirmations) {
  closeMenu();
  if (
    dirty.value ||
    busy.value ||
    !(await ask(`«${form.title}». ${confirmations[action]}`, 'Подтвердить'))
  )
    return;
  busy.value = true;
  try {
    const result = await $fetch('/api/admin/posts', {
      method: 'PATCH',
      headers: { 'X-Editor': 'sakalou' },
      body: { id: form.id, editorRevision: form.editorRevision, action },
      retry: 0
    });
    if (!result?.id) throw Error();
    window.location.reload();
  } catch (e) {
    error.value =
      (e as { data?: { message?: string } }).data?.message ||
      'Не удалось подтвердить действие. Обновите страницу.';
    busy.value = false;
  }
}

const error = ref('');

const { dirty, saving, conflict, problem, savedAt, flush, published } = useAutosave(
  form,
  ready,
  busy,
  hasDraft,
  importing
);

async function removeDraft() {
  closeMenu();
  const { id, editorRevision } = form;
  if (
    !id ||
    !editorRevision ||
    locked.value ||
    busy.value ||
    dirty.value ||
    importing.value ||
    saving.value ||
    conflict.value
  )
    return;
  if (
    !(await ask(
      `Удалить черновик «${form.title || 'Без названия'}» навсегда? Фотографии останутся в медиатеке.`,
      'Удалить черновик'
    ))
  )
    return;

  busy.value = true;
  try {
    const deleted = await $fetch(`/api/admin/posts/${id}`, {
      method: 'DELETE',
      retry: 0,
      headers: { 'X-Editor': 'sakalou', 'X-Editor-Revision': editorRevision }
    });
    if (deleted?.id !== id) throw Error();
  } catch (e) {
    error.value =
      (e as { statusCode?: number }).statusCode === 409
        ? 'Черновик изменён, опубликован или уже удалён. Обновите страницу.'
        : 'Не удалось подтвердить удаление. Проверьте список публикаций.';
    return;
  } finally {
    busy.value = false;
  }

  await router.replace(listPath.value);
}

const saveLabel = computed(() => {
  if (!ready.value) return '';
  if (busy.value || saving.value) return 'Сохранение…';
  if (conflict.value) return 'Конфликт версий';
  if (dirty.value) return problem.value ? 'Повторить сохранение' : 'Не сохранено';
  if (savedAt.value) return 'Сохранено в ' + savedAt.value;
  return form.id ? 'Сохранено' : '';
});

const seo = useTemplateRef('seo');

const linkOpen = ref(false);
const youtubeOpen = ref(false);
const linkHint = ref(false);

function openLink() {
  const instance = editor.value;
  if (!instance) return;
  const { selection, doc } = instance.state;
  if (selection instanceof AllSelection && doc.childCount === 1 && doc.firstChild?.isTextblock) {
    instance.commands.setTextSelection({ from: 1, to: doc.content.size - 1 });
  }
  const { $from, $to } = instance.state.selection;
  linkHint.value = !$from.parent.isTextblock || !$from.sameParent($to) || instance.isActive('code');
  linkOpen.value = !linkHint.value;
}

// Расширения и настройки Tiptap
const photoNode = TiptapNode.create({
  name: 'photo',
  group: 'block',
  atom: true,
  draggable: true,
  addOptions: () => ({ photos }),
  addAttributes: () => ({ photoId: { default: null }, caption: { default: '' } }),
  parseHTML: () => [
    {
      tag: 'figure[data-photo-id]',
      getAttrs: (el) => {
        const photoId = el.dataset.photoId;
        return photoId && Object.hasOwn(photos, photoId)
          ? { photoId, caption: (el.dataset.caption ?? '').slice(0, 1000) }
          : false;
      }
    }
  ],
  renderHTML: ({ node }) => [
    'figure',
    { 'data-photo-id': node.attrs.photoId, 'data-caption': node.attrs.caption }
  ],
  addNodeView() {
    return VueNodeViewRenderer(EditorPhoto);
  }
});

const editor = useEditor({
  extensions: [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      code: false,
      codeBlock: false,
      dropcursor: { color: 'var(--color-sky-600)', width: 3 },
      underline: false,
      link: {
        openOnClick: false,
        autolink: false,
        linkOnPaste: false,
        isAllowedUri: isArticleLink,
        HTMLAttributes: { target: '_blank', rel: 'noopener' }
      }
    }),
    // Только для чтения и сохранения старого оформления, без команд и автозамены.
    Mark.create({ name: 'code', excludes: '_', code: true, renderHTML: () => ['code', 0] }),
    Extension.create({
      name: 'uniquePhotos',
      addProseMirrorPlugins() {
        return [
          new Plugin({
            filterTransaction(tr, state) {
              return (
                !tr.docChanged ||
                !['paste', 'drop'].includes(tr.getMeta('uiEvent')) ||
                !addsDuplicate(state.doc, tr.doc)
              );
            }
          })
        ];
      }
    }),
    photoNode,
    TiptapNode.create({
      name: 'youtube',
      draggable: true,
      group: 'block',
      atom: true,
      addAttributes: () => ({
        id: { default: null },
        title: { default: '' },
        horizontal: { default: true }
      }),
      parseHTML: () => [
        {
          tag: 'div[data-youtube-id]',
          getAttrs: (el) => {
            const id = el.dataset.youtubeId;
            return id && youtubeId.test(id)
              ? { id, title: el.dataset.title ?? '', horizontal: el.dataset.horizontal !== 'false' }
              : false;
          }
        }
      ],
      renderHTML: ({ node }) => [
        'div',
        {
          'data-youtube-id': node.attrs.id,
          'data-title': node.attrs.title,
          'data-horizontal': String(node.attrs.horizontal)
        },
        'https://youtu.be/' + node.attrs.id
      ],
      addNodeView() {
        return VueNodeViewRenderer(EditorYoutube);
      }
    })
  ],
  content: form.body as JSONContent,
  editorProps: {
    handleDOMEvents: {
      drop(view, event) {
        if (!dragging || event.dataTransfer?.getData('application/x-sakalou-photo') !== dragging.id)
          return false;
        event.preventDefault();
        const point = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (point) pick(dragging, point.pos);
        dragging = undefined;
        return true;
      }
    },
    handleKeyDown(_view, event) {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.code !== 'KeyK'
      )
        return false;
      openLink();
      return true;
    },
    ...clipboardProps(),
    attributes: {
      class:
        'prose prose-base lg:prose-lg dark:prose-invert max-w-none min-h-[360px] focus:outline-none prose-p:max-w-3xl prose-ol:max-w-3xl prose-ul:max-w-3xl prose-h2:max-w-3xl prose-h2:font-raleway prose-h2:text-xl lg:prose-h2:text-2xl prose-h2:font-semibold prose-a:text-sky-600 prose-a:underline-offset-4 dark:prose-a:text-sky-300',
      'aria-label': 'Текст статьи'
    }
  },
  onSelectionUpdate: () => {
    linkHint.value = false;
  },
  onUpdate: ({ editor }) => {
    form.body = editor.getJSON() as Doc;
  }
});

function clearFormatting() {
  const instance = editor.value;
  if (!instance) return;
  const { empty, $from } = instance.state.selection;
  const chain = instance.chain().focus();
  if (empty && $from.parent.isTextblock) {
    chain.setTextSelection({ from: $from.start(), to: $from.end() });
  }
  chain.unsetBold().unsetItalic().unsetStrike().unsetMark('code');
  if (empty && $from.parent.isTextblock) chain.setTextSelection($from.pos);
  chain.clearNodes().run();
}

// У старых ссылок нет target. Явный null сохраняет прежнее поведение при загрузке в Tiptap.
function prepareLinks(nodes: Doc['content']) {
  for (const node of nodes) {
    if (node.type === 'text') {
      for (const mark of node.marks ?? []) {
        if (mark.type === 'link') mark.attrs.target ??= null;
      }
    } else if ('content' in node && node.content) prepareLinks(node.content);
  }
}

const previewPost = computed<Post>(() => ({
  ...form,
  cover: '',
  photos: form.showPhotoLocations
    ? photos
    : Object.fromEntries(
        Object.entries(photos).map(([id, p]) => [id, { ...p, location: undefined }])
      ),
  stats: trackFiles.value.length
    ? { ...totals(trackFiles.value), ...form.trackOverrides }
    : undefined
}));

onMounted(async () => {
  if (!route.query.draft) return;
  try {
    const result = await $fetch(`/api/admin/posts/${Number(route.query.draft)}`);
    const { article, photos: loaded } = result;
    trackFiles.value = result.tracks;
    status.value = result.status;
    hasDraft.value = result.hasDraft;
    hasPrevious.value = result.hasPrevious;
    Object.assign(photos, loaded);
    for (const key of Object.keys(form) as (keyof ArticleForm)[])
      if (article[key] != null) Object.assign(form, { [key]: article[key] });
    form.id = article.id;
    try {
      lastAlbum.value = localStorage.getItem(albumKey(article.id)) ?? '';
      const stored = localStorage.getItem(albumKey(article.id) + ':positions');
      if (stored) positions.value = JSON.parse(stored) ?? {};
    } catch {
      // Повреждённая настройка не должна мешать открытию статьи.
    }
    form.editorRevision = article.editorRevision;
    prepareLinks(form.body.content);
    if (
      !editor.value?.commands.setContent(form.body as JSONContent, {
        emitUpdate: false,
        errorOnInvalidContent: true
      })
    )
      throw Error();
    ready.value = true;
  } catch {
    error.value = 'Не удалось открыть запись. Проверьте вход или вернитесь к списку.';
  }
});

function pick(photo: PublicPhoto, position?: number) {
  if (!photo.alt.trim()) return;

  if (picker.value === 'cover') {
    photos[photo.id] = photo;
    form.coverPhotoId = photo.id;
  } else {
    const view = editor.value?.view;
    if (!view) return;
    const transaction = insertPhoto(view.state, photo.id, position);
    if (!transaction) return;
    photos[photo.id] = photo;
    view.dispatch(transaction);
    nextTick(() => view.focus());
  }
  picker.value = undefined;
}

function copySeo() {
  form.seoTitle = form.socialTitle = form.title;
  form.seoDescription = form.socialDescription = form.description;
}

async function publishArticle() {
  if (importing.value || saving.value || busy.value || conflict.value) return;
  error.value = '';
  if (!form.date || (form.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug))) {
    error.value = 'Проверьте дату и адрес статьи.';
    return;
  }
  const issue = publicationError(form);
  if (issue) {
    error.value = issue;
    openPanel('article');
    if (issue.startsWith('Заполните') && seo.value) seo.value.open = true;
    return;
  }
  const warning = hasPrevious.value
    ? ' Предыдущая версия в истории будет заменена последней публикацией.'
    : '';
  if (
    !(await ask(
      'Опубликовать на /' + form.category + '/' + form.slug + '?' + warning,
      'Опубликовать'
    ))
  )
    return;
  if (saving.value || conflict.value) {
    error.value = 'Проверьте состояние сохранения и повторите публикацию.';
    return;
  }
  busy.value = true;
  // Открываем вкладку в обработчике клика, пока браузер разрешает это без блокировки.
  const tab = window.open('about:blank', '_blank');
  if (tab) {
    tab.opener = null;
    tab.document.title = 'Публикация…';
    tab.document.body.textContent = 'Публикуем статью…';
  }
  try {
    const res = await $fetch('/api/admin/posts', {
      method: 'POST',
      headers: { 'X-Editor': 'sakalou' },
      body: { ...form, publish: true },
      retry: 0
    });
    if (!res?.id || !res.editorRevision || res.status !== 'published') throw Error();
    form.id = res.id;
    form.editorRevision = res.editorRevision;
    form.slug = res.slug;
    hasPrevious.value = locked.value;
    status.value = 'published';
    hasDraft.value = false;
    published();
    if (!route.query.draft) void router.replace({ query: { draft: res.id } });
  } catch (e) {
    tab?.close();
    const reason = (e as { data?: { message?: string } }).data?.message;
    error.value =
      reason || 'Не удалось сохранить. Проверьте соединение и вход в Cloudflare Access.';
    return;
  } finally {
    busy.value = false;
  }
  if (tab && !tab.closed) tab.location.replace('/' + form.category + '/' + form.slug);
}
</script>

<template>
  <AdminBreadcrumbs v-if="ready" :items="crumbs" />

  <div class="sticky top-0 z-30 mb-5 bg-white dark:bg-neutral-900">
    <div
      class="grid h-(--editor-bar) grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 border-b border-(--line) text-sm sm:gap-x-4 lg:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
    >
      <NuxtLink :to="listPath" class="flex items-center gap-1.5 hover:underline"
        ><EditorIcon name="ArrowLeft" />{{ CATEGORY_NAMES[form.category] }}</NuxtLink
      >

      <span class="truncate border-l border-(--line) pl-2 text-(--muted) sm:pl-4">
        {{
          !ready
            ? 'Редактор'
            : status === 'published'
              ? 'На сайте'
              : status === 'unpublished'
                ? 'Снято с публикации'
                : form.id
                  ? 'Черновик'
                  : 'Новая статья'
        }}
        <span v-if="locked && (hasDraft || dirty)" class="text-amber-900 dark:text-amber-300">
          · Есть правки</span
        >
      </span>

      <span class="max-w-36 truncate text-right lg:max-w-none" aria-live="polite">
        <button
          v-if="saveLabel"
          class="save-status px-1 py-2 tabular-nums enabled:underline enabled:underline-offset-4 enabled:hover:no-underline disabled:text-(--muted)"
          :disabled="busy || importing || saving || conflict || !ready || !dirty"
          :title="dirty ? 'Сохранить черновик (⌘S / Ctrl+S)' : undefined"
          @click="flush()"
        >
          {{ saveLabel }}
        </button>
      </span>

      <div class="col-span-3 flex items-center justify-end gap-2 lg:col-span-1">
        <button
          class="grid size-8 place-items-center rounded hover:bg-(--hover)"
          title="Предпросмотр"
          aria-label="Предпросмотр"
          aria-haspopup="dialog"
          :disabled="!ready || busy || importing"
          @click="preview = true"
        >
          <EditorIcon name="Eye" />
        </button>

        <button
          class="action"
          :disabled="
            busy || importing || saving || conflict || !ready || (locked && !dirty && !hasDraft)
          "
          @click="publishArticle"
        >
          Опубликовать<span v-if="locked" class="hidden sm:inline">изменения</span>
        </button>

        <details
          v-if="ready && form.id"
          ref="menu"
          class="relative"
          @keydown.esc.prevent="closeMenu()"
        >
          <summary
            class="grid size-9 list-none place-items-center rounded hover:bg-(--hover) [&::-webkit-details-marker]:hidden"
            title="Другие действия"
            aria-label="Другие действия"
          >
            <EditorIcon name="EllipsisHorizontal" />
          </summary>

          <div
            class="absolute top-full right-0 mt-1 grid max-h-[60dvh] w-72 max-w-[85vw] gap-1 overflow-y-auto rounded-lg border border-(--line) bg-(--surface) p-2 shadow-lg [&>*]:rounded [&>*]:px-3 [&>*]:py-2 [&>a:hover]:bg-(--hover) [&>button:enabled:hover]:bg-(--hover)"
          >
            <a
              v-if="status === 'published'"
              :href="'/' + form.category + '/' + form.slug"
              target="_blank"
              rel="noopener"
              class="text-(--accent)"
              @click="closeMenu()"
              >Открыть на сайте ↗</a
            >

            <button
              v-if="!locked"
              class="text-left text-(--error)"
              :disabled="busy || importing || dirty || saving || conflict"
              @click="removeDraft"
            >
              Удалить черновик
            </button>
            <button
              v-else-if="hasDraft"
              class="text-left"
              :disabled="busy || importing || dirty || saving || conflict"
              @click="change('discard')"
            >
              Отменить правки
            </button>
            <button
              v-else-if="hasPrevious"
              class="text-left"
              :disabled="busy || importing || dirty || saving || conflict"
              @click="change('restore')"
            >
              Восстановить предыдущую версию в черновик
            </button>

            <button
              v-if="status === 'published'"
              class="text-left"
              :disabled="busy || importing || dirty || saving || conflict"
              @click="change('unpublish')"
            >
              Снять с публикации
            </button>
            <button
              v-else-if="status === 'unpublished'"
              class="text-left"
              :disabled="busy || importing || dirty || saving || conflict"
              @click="change('republish')"
            >
              Вернуть последнюю публикацию
            </button>

            <span v-if="dirty" class="muted"
              >Для управления версиями сначала сохраните изменения.</span
            >
          </div>
        </details>
      </div>
    </div>

    <div
      v-if="problem || error"
      class="editor-alerts flex h-16 flex-col overflow-y-auto bg-red-50 px-3 py-1 dark:bg-red-950"
    >
      <p v-if="problem" role="alert" class="error my-auto">
        {{ problem }}
      </p>
      <p v-if="error" role="alert" class="error my-auto">
        {{ error }}
      </p>
    </div>
  </div>

  <ArticlePreview
    v-if="preview"
    :post="previewPost"
    :track-ids="form.trackIds"
    @close="preview = false"
  />

  <div
    v-show="ready"
    :inert="busy"
    class="grid items-start gap-6"
    :style="
      desktop
        ? {
            gridTemplateColumns: collapsed
              ? 'minmax(0,1fr) 36px'
              : `minmax(0,1fr) min(${width}px, 56%)`
          }
        : undefined
    "
  >
    <section class="min-w-0 lg:self-stretch">
      <PageTitle :aria-label="form.title.trim() || 'Новая запись'">
        <textarea
          v-model="form.title"
          aria-label="Заголовок"
          placeholder="Заголовок статьи"
          maxlength="240"
          rows="2"
          class="article-title block w-full resize-y placeholder:text-neutral-400"
        />
      </PageTitle>

      <div
        v-if="editor"
        class="tools sticky top-(--editor-top) z-10 mb-5 flex flex-wrap gap-0.5 border-y border-(--line) bg-white py-2 text-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
        role="toolbar"
        aria-label="Форматирование"
        @mousedown.prevent
      >
        <button title="Отменить" aria-label="Отменить" @click="editor.chain().focus().undo().run()">
          <EditorIcon name="ArrowUturnLeft" />
        </button>

        <button
          title="Повторить"
          aria-label="Повторить"
          @click="editor.chain().focus().redo().run()"
        >
          <EditorIcon name="ArrowUturnRight" />
        </button>

        <span aria-hidden="true" class="mx-0.5 h-5 w-px self-center bg-(--line)" />

        <button
          title="Заголовок H2"
          :aria-pressed="editor.isActive('heading', { level: 2 })"
          aria-label="Заголовок H2"
          @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
        >
          <EditorIcon name="H2" />
        </button>

        <button
          title="Заголовок H3"
          :aria-pressed="editor.isActive('heading', { level: 3 })"
          aria-label="Заголовок H3"
          @click="editor.chain().focus().toggleHeading({ level: 3 }).run()"
        >
          <EditorIcon name="H3" />
        </button>

        <span aria-hidden="true" class="mx-0.5 h-5 w-px self-center bg-(--line)" />

        <button
          title="Жирный"
          :aria-pressed="editor.isActive('bold')"
          aria-label="Жирный"
          @click="editor.chain().focus().toggleBold().run()"
        >
          <EditorIcon name="Bold" />
        </button>

        <button
          title="Курсив"
          :aria-pressed="editor.isActive('italic')"
          aria-label="Курсив"
          @click="editor.chain().focus().toggleItalic().run()"
        >
          <EditorIcon name="Italic" />
        </button>

        <button
          title="Зачёркнутый"
          :aria-pressed="editor.isActive('strike')"
          aria-label="Зачёркнутый"
          @click="editor.chain().focus().toggleStrike().run()"
        >
          <EditorIcon name="Strikethrough" />
        </button>

        <span aria-hidden="true" class="mx-0.5 h-5 w-px self-center bg-(--line)" />

        <button
          title="Маркированный список"
          :aria-pressed="editor.isActive('bulletList')"
          aria-label="Маркированный список"
          @click="editor.chain().focus().toggleBulletList().run()"
        >
          <EditorIcon name="ListBullet" />
        </button>

        <button
          title="Нумерованный список"
          :aria-pressed="editor.isActive('orderedList')"
          aria-label="Нумерованный список"
          @click="editor.chain().focus().toggleOrderedList().run()"
        >
          <EditorIcon name="NumberedList" />
        </button>

        <button
          title="Цитата"
          :aria-pressed="editor.isActive('blockquote')"
          aria-label="Цитата"
          @click="editor.chain().focus().toggleBlockquote().run()"
        >
          <EditorIcon name="Quote" />
        </button>

        <button
          title="Горизонтальный разделитель"
          aria-label="Горизонтальный разделитель"
          @click="editor.chain().focus().setHorizontalRule().run()"
        >
          <EditorIcon name="Minus" />
        </button>

        <span aria-hidden="true" class="mx-0.5 h-5 w-px self-center bg-(--line)" />

        <button
          title="Сбросить форматирование, сохранив ссылки"
          aria-label="Сбросить форматирование, сохранив ссылки"
          @click="clearFormatting"
        >
          <EditorIcon name="Clear" />
        </button>

        <span aria-hidden="true" class="mx-0.5 h-5 w-px self-center bg-(--line)" />

        <button
          title="Ссылка (Ctrl/⌘ + K)"
          :aria-pressed="editor.isActive('link')"
          aria-label="Ссылка (Ctrl/⌘ + K)"
          @click="openLink"
        >
          <EditorIcon name="Link" />
        </button>

        <button title="Вставить фотографию" aria-label="Вставить фотографию" @click="openPhotos">
          <EditorIcon name="Photo" />
        </button>

        <button
          title="Вставить видео YouTube"
          aria-label="Вставить видео YouTube"
          @click="youtubeOpen = true"
        >
          <EditorIcon name="VideoCamera" />
        </button>

        <p v-if="linkHint" role="alert" class="error w-full">
          Поставьте курсор в текст или выделите слова внутри одного абзаца без кода.
        </p>
      </div>

      <EditorContent :editor="editor" class="editor-area isolate" />
    </section>

    <aside v-if="desktop && collapsed" class="sticky top-(--editor-top)">
      <button
        class="grid size-9 place-items-center hover:bg-(--hover)"
        title="Развернуть панель"
        aria-label="Развернуть панель"
        @click="collapsed = false"
      >
        <EditorIcon name="ChevronDoubleLeft" />
      </button>
    </aside>

    <aside v-show="!desktop || !collapsed" class="relative min-w-0 self-stretch">
      <button
        v-if="desktop"
        class="panel-resizer absolute top-0 -left-5 h-full w-4 touch-none select-none before:mx-auto before:block before:h-full before:w-px before:bg-(--line) hover:before:bg-neutral-400"
        aria-label="Ширина панели"
        title="Перетащите для изменения ширины"
        @pointerdown.prevent="startResize"
        @pointermove="dragResize"
        @keydown.left.prevent="resize(width + 20)"
        @keydown.right.prevent="resize(width - 20)"
        @dblclick="resize(360)"
      />

      <div
        class="flex min-w-0 flex-col gap-3 lg:sticky lg:top-(--editor-top) lg:h-[calc(100dvh-var(--editor-top))]"
      >
        <div class="flex min-h-[50px] items-center gap-1 border-y border-(--line)">
          <template v-for="(label, key) in tabs" :key="key">
            <button
              v-if="desktop || key !== 'photos'"
              class="border-b-2 px-3 py-2 text-sm font-medium"
              :class="
                tab === key || (!desktop && key === 'article' && tab === 'photos')
                  ? 'border-current text-neutral-950 dark:text-white'
                  : 'border-transparent text-neutral-500 dark:text-neutral-400'
              "
              :aria-pressed="tab === key || (!desktop && key === 'article' && tab === 'photos')"
              @click="openPanel(key)"
            >
              {{ label }}
            </button>
          </template>

          <button
            v-if="desktop"
            title="Свернуть панель"
            aria-label="Свернуть панель"
            class="ml-auto p-2"
            @click="collapsed = true"
          >
            <EditorIcon name="ChevronDoubleRight" />
          </button>
        </div>

        <MediaPicker
          v-if="showPhotos"
          v-show="desktop && tab === 'photos'"
          inline
          :cover="false"
          :initial-album="lastAlbum"
          :positions="positions"
          :inserted-photos="insertedPhotos"
          @remember="rememberPosition"
          @select-album="lastAlbum = $event"
          @pick="pick"
          @drag-photo="dragging = $event"
        />

        <div
          v-show="tab === 'article' || (!desktop && tab === 'photos')"
          class="divide-y divide-(--line) overflow-y-auto px-1 pb-1"
        >
          <div class="space-y-4 pb-5">
            <h2 class="font-semibold">Параметры статьи</h2>

            <label class="field"
              >Раздел<select v-model="form.category" :disabled="locked || importing">
                <option value="blog">Блог</option>
                <option value="rides">Велоотчёты</option>
              </select></label
            >

            <label class="field"
              >Адрес<input
                v-model.trim="form.slug"
                :readonly="locked"
                placeholder="minsk-brest"
                maxlength="160"
                autocapitalize="off"
              /><small>/{{ form.category }}/{{ form.slug || '…' }}</small></label
            >

            <label class="field"
              >{{ form.category === 'rides' ? 'Дата поездки' : 'Дата статьи'
              }}<input v-model="form.date" type="date" @input="dateEdited = true"
            /></label>

            <label class="field"
              >Описание для карточки<textarea v-model="form.description" rows="3" />
            </label>

            <label class="flex items-start gap-2 text-sm"
              ><input v-model="form.showPhotoLocations" class="mt-1" type="checkbox" />Показывать
              разрешённые координаты фотографий</label
            >
          </div>

          <div class="grid gap-3 py-5">
            <h2 class="font-semibold">Обложка</h2>

            <Photo
              v-if="cover"
              :photo="cover"
              fit="cover"
              sizes="300px"
              class="aspect-4/3 overflow-hidden"
            />

            <button class="secondary" @click="picker = 'cover'">
              {{ cover ? 'Заменить обложку' : 'Выбрать обложку' }}
            </button>
          </div>

          <details ref="seo" class="py-5">
            <summary class="font-semibold">Поиск и соцсети</summary>

            <div class="mt-4 grid gap-4">
              <button class="secondary" @click="copySeo">Скопировать из статьи</button>

              <label class="field"
                >Заголовок для поиска<input v-model="form.seoTitle" /><small
                  >{{ form.seoTitle.length }} знаков · ориентир 50–60</small
                ></label
              >

              <label class="field"
                >Описание для поиска<textarea v-model="form.seoDescription" rows="3" /><small
                  >{{ form.seoDescription.length }} знаков · ориентир 120–160</small
                ></label
              >

              <label class="field"
                >Заголовок для соцсетей<input v-model="form.socialTitle" /><small
                  >{{ form.socialTitle.length }} знаков · ориентир до 70</small
                ></label
              >

              <label class="field"
                >Описание для соцсетей<textarea v-model="form.socialDescription" rows="3" /><small
                  >{{ form.socialDescription.length }} знаков · ориентир до 200</small
                ></label
              >
            </div>
          </details>
        </div>

        <div v-show="tab === 'tracks'" class="divide-y divide-(--line) overflow-y-auto px-1 pb-1">
          <TrackLinks v-model="form.trackLinks" />

          <TrackImport
            v-model:date="form.date"
            v-model:corrections="form.trackOverrides"
            v-model:importing="importing"
            :files="trackFiles"
            :auto-date="form.category === 'rides' && !dateEdited && newArticle && !locked"
            @update:files="updateTracks"
          />
        </div>
      </div>
    </aside>
  </div>

  <LinkDialog
    v-if="linkOpen && editor"
    :editor="editor"
    @close="
      linkOpen = false;
      editor.commands.focus();
    "
  />

  <YoutubeDialog
    v-if="youtubeOpen"
    @close="youtubeOpen = false"
    @save="editor?.chain().focus().insertContent({ type: 'youtube', attrs: $event }).run()"
  />

  <MediaPicker
    v-if="picker"
    :initial-album="lastAlbum"
    :positions="positions"
    :inserted-photos="insertedPhotos"
    :cover="picker === 'cover'"
    @remember="rememberPosition"
    @select-album="rememberPickerAlbum"
    @close="picker = undefined"
    @pick="pick"
  />
</template>

<style scoped>
button.save-status:disabled {
  opacity: 1;
}

.tools button {
  padding: 0.375rem;
  border-radius: 0.35rem;
  font-size: 0.95rem;
}
.editor-area :deep(.tiptap:focus-visible),
.article-title:focus-visible {
  outline: none;
}
button.panel-resizer {
  cursor: col-resize;
}
.tools button:hover {
  background: var(--hover);
}
.tools button[aria-pressed='true'] {
  background: var(--color-neutral-200);
  color: black;
}
.dark .tools button[aria-pressed='true'] {
  background: var(--color-neutral-600);
  color: white;
}
.editor-area :deep(.tiptap p.is-empty:first-child)::before {
  content: 'Начните писать…';
  color: var(--color-neutral-400);
  float: left;
  pointer-events: none;
  height: 0;
}
.editor-area :deep(.tiptap p) {
  min-height: 1.55em;
}
.editor-area :deep(.tiptap) {
  overflow-wrap: anywhere;
}
</style>

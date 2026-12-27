<script setup lang="ts">
import { EditorContent, useEditor, VueNodeViewRenderer } from '@tiptap/vue-3';
import { Node, type JSONContent } from '@tiptap/core';
import { AllSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { Photo } from '~/entities/photo';
import { photoIds, publicationError, type ArticleForm } from '#shared/admin/article';
import type { PhotoMap, PublicPhoto } from '#shared/types/photo';
import type { Doc } from '#shared/content/doc';
import { clipboardProps } from './clipboard';
import { youtubeId } from '#shared/content/youtube';
import LinkDialog from './LinkDialog.vue';
import { isArticleLink } from '#shared/content/link';
import EditorYoutube from './EditorYoutube.vue';
import YoutubeDialog from './YoutubeDialog.vue';
import EditorPhoto from './EditorPhoto.vue';
import { useAutosave } from './useAutosave';
import MediaPicker, { type AlbumPosition } from './MediaPicker.vue';
import TrackLinks from './TrackLinks.vue';
import TrackImport from '../track-import/TrackImport.vue';
import { totals, type EditorTrack } from '#shared/admin/tracks';

const trackFiles = shallowRef<EditorTrack[]>([]);
const importing = ref(false);
const dateEdited = ref(false);
const route = useRoute();
const router = useRouter();
const newArticle = !route.query.draft;
const listPath = useState('admin-list-path', () => '/admin');

const form = reactive<ArticleForm>({
  category: 'blog',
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
function updateTracks(files: EditorTrack[]) {
  trackFiles.value = files;
  form.trackIds = files.map((f) => f.id);
}
const photos = reactive<PhotoMap>({});
const picker = ref<'cover' | 'body'>();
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
const busy = ref(false);
const ready = ref(!route.query.draft);

const status = ref<'published' | 'unpublished' | 'draft'>('draft');
const locked = computed(() => status.value !== 'draft');
const hasDraft = ref(false);
const hasPrevious = ref(false);
const confirmations = {
  discard: 'Удалить сохранённые правки? Последняя публикация и её история сохранятся.',
  restore: 'Скопировать предыдущую публикацию в черновик? На сайте ничего не изменится.',
  unpublish:
    'Снять статью с публикации? Она станет недоступна по ссылке. Текст и черновик сохранятся.',
  republish: 'Вернуть на сайт последнюю опубликованную версию без правок из черновика?'
};
async function change(action: keyof typeof confirmations) {
  if (dirty.value || busy.value || !window.confirm(`«${form.title}». ${confirmations[action]}`))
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
const photoNode = Node.create({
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
      heading: { levels: [2] },
      codeBlock: false,
      dropcursor: { color: '#176149', width: 3 },
      underline: false,
      link: {
        openOnClick: false,
        autolink: false,
        linkOnPaste: false,
        isAllowedUri: isArticleLink,
        HTMLAttributes: { target: '_blank', rel: 'noopener' }
      }
    }),
    photoNode,
    Node.create({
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
        'prose prose-lg max-w-none focus:outline-none min-h-[360px] py-5 sm:-mx-8 sm:px-8 prose-a:text-emerald-700 dark:prose-invert dark:prose-a:text-emerald-300',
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
  chain.unsetBold().unsetItalic().unsetStrike().unsetCode();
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

function pick(photo: PublicPhoto) {
  photos[photo.id] = photo;
  if (picker.value === 'cover') form.coverPhotoId = photo.id;
  else
    editor.value
      ?.chain()
      .focus()
      .insertContent({ type: 'photo', attrs: { photoId: photo.id, caption: '' } })
      .run();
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
    if (issue.startsWith('Заполните') && seo.value) seo.value.open = true;
    return;
  }
  const warning = hasPrevious.value
    ? ' Предыдущая версия в истории будет заменена последней публикацией.'
    : '';
  if (!window.confirm('Опубликовать на /' + form.category + '/' + form.slug + '?' + warning))
    return;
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
  else preview.value = false;
}
</script>
<template>
  <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
    <div>
      <NuxtLink :to="listPath" class="muted">← Публикации</NuxtLink>
      <h1 class="mt-1 font-raleway text-2xl font-bold">
        {{
          preview
            ? 'Предпросмотр'
            : locked
              ? status === 'published'
                ? 'На сайте'
                : 'Снято с публикации'
              : form.id
                ? 'Черновик'
                : 'Новая статья'
        }}
      </h1>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <span class="muted mr-2" aria-live="polite">{{
        saving || busy
          ? 'Сохранение…'
          : dirty
            ? 'Есть несохранённые изменения'
            : savedAt
              ? 'Сохранено в ' + savedAt
              : ''
      }}</span>
      <button class="secondary" :disabled="!ready || busy || importing" @click="preview = !preview">
        {{ preview ? 'Редактировать' : 'Предпросмотр' }}
      </button>
      <button
        class="secondary"
        :disabled="busy || importing || saving || conflict || !ready || !dirty"
        @click="flush()"
      >
        Сохранить черновик
      </button>
      <button
        class="action"
        :disabled="
          busy || importing || saving || conflict || !ready || (locked && !dirty && !hasDraft)
        "
        @click="publishArticle"
      >
        {{ locked ? 'Опубликовать изменения' : 'Опубликовать' }}
      </button>
    </div>
  </div>
  <section
    v-if="ready && locked && !preview"
    class="panel mb-5 flex flex-wrap items-center gap-3 p-4 text-sm"
  >
    <span v-if="hasDraft" class="text-amber-900 dark:text-amber-300"
      >Есть неопубликованные изменения</span
    >
    <a
      v-if="status === 'published'"
      :href="'/' + form.category + '/' + form.slug"
      target="_blank"
      rel="noopener"
      class="text-(--accent)"
      >Открыть на сайте ↗</a
    >
    <button
      v-if="hasDraft"
      class="secondary"
      :disabled="busy || importing || dirty"
      @click="change('discard')"
    >
      Отменить правки
    </button>
    <button
      v-else-if="hasPrevious"
      class="secondary"
      :disabled="busy || importing || dirty"
      @click="change('restore')"
    >
      Восстановить предыдущую версию в черновик
    </button>
    <button
      v-if="status === 'published'"
      class="secondary"
      :disabled="busy || importing || dirty"
      @click="change('unpublish')"
    >
      Снять с публикации
    </button>
    <button
      v-else
      class="secondary"
      :disabled="busy || importing || dirty"
      @click="change('republish')"
    >
      Вернуть последнюю публикацию
    </button>
    <span v-if="dirty" class="muted">Для управления версиями сначала сохраните изменения.</span>
  </section>
  <p v-if="problem" role="alert" class="error mb-4 rounded-lg bg-red-50 p-3 dark:bg-red-950">
    {{ problem }}
  </p>
  <p v-if="error" role="alert" class="error mb-4 rounded-lg bg-red-50 p-3 dark:bg-red-950">
    {{ error }}
  </p>
  <div v-if="ready && preview" class="-mx-1 md:-mx-6">
    <div class="mx-auto max-w-5xl">
      <PostArticle :post="previewPost" :preview-ids="form.trackIds" />
    </div>
  </div>
  <div
    v-show="ready && !preview"
    :inert="busy"
    class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
  >
    <section class="panel min-w-0 px-5 py-6 sm:px-9">
      <textarea
        v-model="form.title"
        aria-label="Заголовок"
        placeholder="Заголовок статьи"
        maxlength="240"
        rows="2"
        class="w-full resize-y font-raleway text-3xl font-bold placeholder:text-[#8e9b95]"
      />
      <div
        v-if="editor"
        class="tools sticky top-0 z-10 flex flex-wrap gap-1 border-y border-(--line) bg-(--surface) py-2"
        role="toolbar"
        aria-label="Форматирование"
        @mousedown.prevent
      >
        <button title="Отменить" @click="editor.chain().focus().undo().run()">↶</button>
        <button title="Повторить" @click="editor.chain().focus().redo().run()">↷</button>
        <button
          title="Подзаголовок"
          :aria-pressed="editor.isActive('heading')"
          @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
        >
          H2
        </button>
        <button
          title="Жирный"
          :aria-pressed="editor.isActive('bold')"
          @click="editor.chain().focus().toggleBold().run()"
        >
          <b>Ж</b>
        </button>
        <button
          title="Курсив"
          :aria-pressed="editor.isActive('italic')"
          @click="editor.chain().focus().toggleItalic().run()"
        >
          <i>К</i>
        </button>
        <button
          title="Зачёркнутый"
          :aria-pressed="editor.isActive('strike')"
          @click="editor.chain().focus().toggleStrike().run()"
        >
          <s>З</s>
        </button>
        <button
          title="Строчный код"
          :aria-pressed="editor.isActive('code')"
          @click="editor.chain().focus().toggleCode().run()"
        >
          &lt;/&gt;
        </button>
        <button
          title="Маркированный список"
          :aria-pressed="editor.isActive('bulletList')"
          @click="editor.chain().focus().toggleBulletList().run()"
        >
          • Список
        </button>
        <button
          title="Нумерованный список"
          :aria-pressed="editor.isActive('orderedList')"
          @click="editor.chain().focus().toggleOrderedList().run()"
        >
          1. Список
        </button>
        <button
          title="Цитата"
          :aria-pressed="editor.isActive('blockquote')"
          @click="editor.chain().focus().toggleBlockquote().run()"
        >
          ❝
        </button>
        <button
          title="Горизонтальный разделитель"
          @click="editor.chain().focus().setHorizontalRule().run()"
        >
          ―
        </button>
        <button title="Сбросить форматирование, сохранив ссылки" @click="clearFormatting">
          Сбросить формат
        </button>
        <button
          title="Ссылка (Ctrl/⌘ + K)"
          :aria-pressed="editor.isActive('link')"
          @click="openLink"
        >
          Ссылка
        </button>
        <button class="text-(--accent)" @click="picker = 'body'">＋ Фото</button>
        <button class="text-(--accent)" @click="youtubeOpen = true">＋ YouTube</button>
        <p v-if="linkHint" role="alert" class="error w-full">
          Поставьте курсор в текст или выделите слова внутри одного абзаца без кода.
        </p>
      </div>
      <EditorContent :editor="editor" class="editor-area" />
    </section>
    <aside class="grid min-w-0 gap-4">
      <div class="panel space-y-4 p-5">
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
      <TrackLinks v-model="form.trackLinks" />
      <TrackImport
        v-model:date="form.date"
        v-model:corrections="form.trackOverrides"
        v-model:importing="importing"
        :files="trackFiles"
        :auto-date="form.category === 'rides' && !dateEdited && newArticle && !locked"
        @update:files="updateTracks"
      />
      <div class="panel grid gap-3 p-5">
        <h2 class="font-semibold">Обложка</h2>
        <Photo
          v-if="cover"
          :photo="cover"
          fit="cover"
          sizes="300px"
          class="aspect-4/3 overflow-hidden rounded-lg"
        />
        <button class="secondary" @click="picker = 'cover'">
          {{ cover ? 'Заменить обложку' : 'Выбрать обложку' }}
        </button>
      </div>
      <details ref="seo" class="panel p-5">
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
    @select-album="lastAlbum = $event"
    @close="picker = undefined"
    @pick="pick"
  />
</template>
<style scoped>
.tools button {
  padding: 0.35rem 0.6rem;
  border-radius: 0.35rem;
  font-size: 0.95rem;
}
.tools button:hover,
.tools button[aria-pressed='true'] {
  background: #e8f2ed;
  color: #12583f;
}
.editor-area :deep(.tiptap p.is-empty:first-child)::before {
  content: 'Начните писать…';
  color: #889691;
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

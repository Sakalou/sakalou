<script setup lang="ts">
import { EditorContent, useEditor, VueNodeViewRenderer } from '@tiptap/vue-3';
import { Node, type JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Photo } from '~/entities/photo';
import { publicationError, type ArticleForm } from '#shared/admin/article';
import type { PhotoMap, PublicPhoto } from '#shared/types/photo';
import type { Doc } from '#shared/content/doc';
import EditorPhoto from './EditorPhoto.vue';
import MediaPicker from './MediaPicker.vue';

const route = useRoute();
const router = useRouter();
const form = reactive<ArticleForm>({
  category: 'blog',
  slug: '',
  title: '',
  description: '',
  date: new Date().toISOString().slice(0, 10),
  trackUrl: '',
  seoTitle: '',
  seoDescription: '',
  socialTitle: '',
  socialDescription: '',
  coverPhotoId: null,
  showPhotoLocations: true,
  body: { type: 'doc', content: [{ type: 'paragraph' }] }
});
const photos = reactive<PhotoMap>({});
const picker = ref<'cover' | 'body'>();
const cover = computed(() => (form.coverPhotoId ? photos[form.coverPhotoId] : undefined));
const preview = ref(false);
const busy = ref(false);
const ready = ref(!route.query.draft);
const dirty = ref(false);
const error = ref('');
const notice = ref('');
const seo = useTemplateRef('seo');
const linkOpen = ref(false);
const href = ref('');
const photoNode = Node.create({
  name: 'photo',
  group: 'block',
  atom: true,
  draggable: true,
  addOptions: () => ({ photos }),
  addAttributes: () => ({ photoId: { default: null }, caption: { default: '' } }),
  renderHTML: () => ['figure'],
  addNodeView() {
    return VueNodeViewRenderer(EditorPhoto);
  }
});
const editor = useEditor({
  extensions: [
    StarterKit.configure({
      heading: { levels: [2] },
      codeBlock: false,
      strike: false,
      underline: false,
      link: {
        openOnClick: false,
        autolink: false,
        linkOnPaste: false,
        HTMLAttributes: { target: null, rel: null }
      }
    }),
    photoNode
  ],
  content: form.body as JSONContent,
  editorProps: {
    attributes: {
      class:
        'prose prose-lg max-w-none focus:outline-none min-h-[360px] py-5 prose-a:text-emerald-700',
      'aria-label': 'Текст статьи'
    }
  },
  onUpdate: ({ editor }) => {
    form.body = editor.getJSON() as Doc;
  }
});
const previewPost = computed<Post>(() => ({
  ...form,
  cover: '',
  photos,
  trackUrl: form.trackUrl || null
}));
watch(
  form,
  () => {
    if (ready.value) {
      dirty.value = true;
      notice.value = '';
    }
  },
  { deep: true, flush: 'sync' }
);
function warn(e: BeforeUnloadEvent) {
  if (dirty.value) {
    e.preventDefault();
    e.returnValue = true;
  }
}
onBeforeRouteLeave(() => !dirty.value || window.confirm('Выйти без сохранения изменений?'));
onMounted(async () => {
  window.addEventListener('beforeunload', warn);
  if (!route.query.draft) return;
  try {
    const { article, photos: loaded } = (await $fetch(
      '/api/admin/posts/' + Number(route.query.draft)
    )) as { article: ArticleForm; photos: PhotoMap };
    Object.assign(photos, loaded);
    for (const key of Object.keys(form) as (keyof ArticleForm)[])
      if (article[key] != null) Object.assign(form, { [key]: article[key] });
    form.id = article.id;
    form.editorRevision = article.editorRevision;
    editor.value?.commands.setContent(form.body as JSONContent, { emitUpdate: false });
    ready.value = true;
  } catch {
    error.value = 'Черновик недоступен. Проверьте вход или вернитесь к списку.';
  }
});
onBeforeUnmount(() => window.removeEventListener('beforeunload', warn));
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
function applyLink() {
  if (!href.value) editor.value?.chain().focus().extendMarkRange('link').unsetLink().run();
  else if (/^https?:\/\//i.test(href.value))
    editor.value?.chain().focus().extendMarkRange('link').setLink({ href: href.value }).run();
  else return;
  linkOpen.value = false;
}
function copySeo() {
  form.seoTitle = form.socialTitle = form.title;
  form.seoDescription = form.socialDescription = form.description;
}
async function save(publish: boolean) {
  error.value = '';
  notice.value = '';
  if (!form.title.trim()) {
    error.value = 'Введите заголовок.';
    return;
  }
  if (!form.date || (form.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug))) {
    error.value = 'Проверьте дату и адрес статьи.';
    return;
  }
  if (publish) {
    const issue = publicationError(form);
    if (issue) {
      error.value = issue;
      if (issue.startsWith('Заполните') && seo.value) seo.value.open = true;
      return;
    }
    if (!window.confirm('Опубликовать на /' + form.category + '/' + form.slug + '?')) return;
  }
  busy.value = true;
  try {
    const res = await $fetch('/api/admin/posts', {
      method: 'POST',
      headers: { 'X-Editor': 'sakalou' },
      body: { ...form, publish },
      retry: 0
    });
    if (!res?.id) throw Error('Повторите вход');
    form.id = res.id;
    form.editorRevision = res.editorRevision ?? undefined;
    dirty.value = false;
    if (publish) {
      await navigateTo('/' + form.category + '/' + res.slug, { external: true });
      return;
    }
    await router.replace({ query: { draft: res.id } });
    notice.value = 'Черновик сохранён';
  } catch (e) {
    const reason = (e as { data?: { message?: string } }).data?.message;
    error.value =
      reason || 'Не удалось сохранить. Проверьте соединение и вход в Cloudflare Access.';
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
    <div>
      <NuxtLink to="/admin" class="muted">← Публикации</NuxtLink>
      <h1 class="mt-1 font-raleway text-2xl font-bold">
        {{ preview ? 'Предпросмотр' : form.id ? 'Черновик' : 'Новая статья' }}
      </h1>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <span class="muted mr-2" aria-live="polite">{{
        busy ? 'Сохранение…' : dirty ? 'Есть изменения' : notice
      }}</span>
      <button class="secondary" :disabled="!ready || busy" @click="preview = !preview">
        {{ preview ? 'Редактировать' : 'Предпросмотр' }}
      </button>
      <button class="secondary" :disabled="busy || !ready" @click="save(false)">
        Сохранить черновик
      </button>
      <button class="action" :disabled="busy || !ready" @click="save(true)">Опубликовать</button>
    </div>
  </div>
  <p v-if="error" role="alert" class="error mb-4 rounded-lg bg-red-50 p-3">{{ error }}</p>
  <div v-if="ready && preview" class="mx-auto max-w-5xl"><PostArticle :post="previewPost" /></div>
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
        class="tools sticky top-0 z-10 flex flex-wrap gap-1 border-y border-[#e1e6e3] bg-white py-2"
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
        <button title="Список" @click="editor.chain().focus().toggleBulletList().run()">
          • Список
        </button>
        <button title="Цитата" @click="editor.chain().focus().toggleBlockquote().run()">❝</button>
        <button
          @click="
            href = editor.getAttributes('link').href ?? '';
            linkOpen = !linkOpen;
          "
        >
          Ссылка
        </button>
        <button class="text-[#176149]" @click="picker = 'body'">＋ Фото</button>
      </div>
      <form v-if="linkOpen" class="mt-3 flex gap-2" @submit.prevent="applyLink">
        <label class="field grow"
          ><input
            v-model="href"
            aria-label="Адрес ссылки"
            type="url"
            placeholder="https://" /></label
        ><button class="secondary">{{ href ? 'Применить' : 'Убрать ссылку' }}</button>
      </form>
      <EditorContent :editor="editor" class="editor-area" />
    </section>
    <aside class="grid min-w-0 gap-4">
      <div class="panel space-y-4 p-5">
        <h2 class="font-semibold">Параметры статьи</h2>
        <label class="field"
          >Раздел<select v-model="form.category">
            <option value="blog">Блог</option>
            <option value="rides">Велоотчёты</option>
          </select></label
        >
        <label class="field"
          >Адрес<input
            v-model.trim="form.slug"
            placeholder="minsk-brest"
            maxlength="160"
            autocapitalize="off"
          /><small>/{{ form.category }}/{{ form.slug || '…' }}</small></label
        >
        <label class="field"
          >{{ form.category === 'rides' ? 'Дата поездки' : 'Дата статьи'
          }}<input v-model="form.date" type="date"
        /></label>
        <label v-if="form.category === 'rides'" class="field"
          >Ссылка на трек<input v-model.trim="form.trackUrl" type="url" placeholder="https://"
        /></label>
        <label class="field"
          >Описание для карточки<textarea v-model="form.description" rows="3" />
        </label>
        <label class="flex items-start gap-2 text-sm"
          ><input v-model="form.showPhotoLocations" class="mt-1" type="checkbox" />Показывать
          разрешённые координаты фотографий</label
        >
      </div>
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
  <MediaPicker v-if="picker" :cover="picker === 'cover'" @close="picker = undefined" @pick="pick" />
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

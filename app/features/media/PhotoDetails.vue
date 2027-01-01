<script setup lang="ts">
import { Photo } from '~/entities/photo';
import { broadcastPhotoAlt } from './photoAlt';
import type { PublicPhoto } from '#shared/types/photo';
import { writeAlbum, mediaError, type Album } from './albums';

const props = defineProps<{ photo: PublicPhoto; album?: Album }>();
const emit = defineEmits<{ close: []; saved: [] }>();

const dialog = useTemplateRef('dialog');

onMounted(() => dialog.value?.showModal());

const url = `/api/admin/photos/${props.photo.id}` as const;

const { data, error: loadError } = useFetch(url, { server: false });

const alt = ref(props.photo.alt);
const visible = ref(false);
const caption = ref('');
const position = ref(1);
const error = ref('');
const busy = ref(false);

const member = computed(() => data.value?.memberships.find((m) => m.id === props.album?.id));

const published = computed(() =>
  data.value?.usages.some((u) => u.status === 'published' && u.slot === 'current')
);

const changedPhoto = computed(
  () =>
    data.value &&
    (alt.value !== data.value.alt ||
      visible.value !== (data.value.hasLocation && data.value.visible))
);

const changedItem = computed(
  () =>
    member.value &&
    (caption.value !== (member.value.caption ?? '') || position.value !== member.value.position)
);

const dirty = computed(() => changedPhoto.value || changedItem.value);

function close() {
  if (!busy.value && (!dirty.value || confirm('Закрыть без сохранения изменений?'))) emit('close');
}

const labels = {
  draft: 'Черновик',
  current: 'Последняя публикация',
  previous: 'Предыдущая публикация'
};

watch(
  data,
  (d) => {
    if (!d) return;
    alt.value = d.alt;
    visible.value = d.hasLocation && d.visible;
    const item = d.memberships.find((m) => m.id === props.album?.id);
    caption.value = item?.caption ?? '';
    position.value = item?.position ?? 1;
  },
  { immediate: true }
);

async function save(type: 'trash' | 'restore' | 'edit' | 'cover') {
  if (!data.value) return;
  if (
    type === 'trash' &&
    !confirm('Переместить фотографию в корзину? Прямая ссылка останется доступной.')
  )
    return;
  if (
    type === 'edit' &&
    visible.value &&
    !data.value.visible &&
    !confirm('Разрешить показ координат во всех статьях, где включён показ мест съёмки?')
  )
    return;
  busy.value = true;
  let savedItem = false;
  try {
    if (type === 'cover' || (type === 'edit' && changedItem.value)) {
      await writeAlbum({
        type: type === 'cover' ? 'cover' : 'item',
        id: props.album?.id,
        photoId:
          type === 'cover' && props.album?.coverPhotoId === props.photo.id ? null : props.photo.id,
        caption: caption.value,
        position: position.value
      });
      savedItem = true;
    }
    if (type === 'trash' || type === 'restore' || (type === 'edit' && changedPhoto.value)) {
      const description = alt.value.trim();
      const result = await $fetch(url, {
        method: 'PATCH',
        headers: { 'X-Editor': 'sakalou' },
        body: {
          revision: data.value.revision,
          action: { type, alt: description, visible: visible.value }
        },
        retry: 0
      });
      if (!result?.id) throw Error();
      if (type === 'edit' && data.value.alt !== description)
        broadcastPhotoAlt({ ...result, alt: description });
    }
    emit('saved');
  } catch (e) {
    error.value = (savedItem ? 'Подпись и порядок сохранены. ' : '') + mediaError(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto max-h-[92svh] w-[min(94vw,960px)] rounded-xl text-inherit backdrop:bg-black/50"
    @cancel.prevent="close"
  >
    <header
      class="sticky top-0 z-10 flex items-center justify-between border-b border-(--line) bg-(--surface) px-5 py-3"
    >
      <h2 class="text-xl font-semibold">Фотография</h2>
      <button class="secondary" :disabled="busy" @click="close">Закрыть</button>
    </header>

    <div class="grid gap-5 p-5 md:grid-cols-2" :inert="busy">
      <div class="min-w-0 space-y-3">
        <Photo :photo="photo" sizes="(max-width:768px) 90vw,450px" class="max-h-[50svh] w-full" />

        <div v-if="data" class="muted space-y-1">
          <p>{{ data.width }} × {{ data.height }} пикселей · {{ data.variants.length }} WebP</p>
          <p>Добавлено {{ formatDate(data.createdAt) }}</p>
          <p v-if="data.takenAt">
            Снято {{ new Date(data.takenAt).toLocaleString('ru-RU', { timeZone: 'UTC' }) }} UTC
          </p>

          <details>
            <summary>Размеры файлов</summary>
            <p v-for="v in data.variants" :key="v.width">
              {{ v.width }} × {{ v.height }} · {{ Math.ceil(v.sizeBytes / 1024) }} КБ
            </p>
          </details>
        </div>
      </div>

      <div class="min-w-0 space-y-4">
        <p v-if="loadError" role="alert" class="error">Не удалось загрузить сведения о фото.</p>
        <template v-else-if="data">
          <template v-if="data.deletedAt">
            <p>{{ data.alt }}</p>
            <p>В корзине с {{ formatDate(data.deletedAt) }}. Прямая ссылка остаётся доступной.</p>
            <button class="action" @click="save('restore')">Восстановить фото</button>
          </template>
          <template v-else>
            <form class="space-y-3" @submit.prevent="save('edit')">
              <label class="field"
                >Описание фотографии (alt)<textarea
                  v-model="alt"
                  :required="published"
                  rows="3"
                  maxlength="500"
                />
              </label>

              <p v-if="!alt.trim()" class="muted">
                {{
                  published
                    ? 'Описание обязательно для опубликованной фотографии.'
                    : 'Добавьте описание, чтобы использовать снимок в статье.'
                }}
              </p>
              <label v-if="data.hasLocation" class="block text-sm"
                ><input v-model="visible" type="checkbox" /> Разрешить показ места съёмки</label
              >
              <p v-else class="muted">У снимка нет координат.</p>

              <p class="muted">
                Изменения применятся сразу во всех статьях. Показ координат также должен быть
                разрешён в статье.
              </p>

              <div v-if="album" class="grid gap-2 border-t border-(--line) pt-4">
                <h3 class="font-semibold">{{ album.title }}</h3>
                <label class="field"
                  >Подпись в альбоме<textarea v-model="caption" maxlength="1000" />
                </label>

                <label class="field"
                  >Место в альбоме (1–{{ album.count }})<input
                    v-model.number="position"
                    type="number"
                    min="1"
                    :max="album.count"
                    :required="published"
                /></label>

                <button type="button" class="secondary" :disabled="dirty" @click="save('cover')">
                  {{
                    album.coverPhotoId === photo.id
                      ? 'Убрать обложку альбома'
                      : 'Сделать обложкой альбома'
                  }}
                </button>
              </div>

              <button class="action" :disabled="(published && !alt.trim()) || !dirty">
                Сохранить изменения
              </button>
            </form>

            <section class="space-y-2 border-t border-(--line) pt-4 text-sm">
              <h3 class="font-semibold">Где используется</h3>

              <p v-for="u in data.usages" :key="u.id + u.slot">
                {{ u.title }} · {{ labels[u.slot]
                }}{{ u.status === 'unpublished' ? ' (снято с сайта)' : '' }} ·
                {{ u.cover ? 'обложка' : '' }}{{ u.cover && u.body ? ' и ' : ''
                }}{{ u.body ? 'текст' : '' }}
              </p>

              <p v-for="m in data.memberships" :key="m.id">
                Альбом «{{ m.title }}» {{ m.cover ? '· обложка' : '' }}
              </p>

              <template v-if="!data.usages.length && !data.memberships.length"
                ><p>Фото нигде не используется.</p>
                <button class="text-(--error) underline" :disabled="dirty" @click="save('trash')">
                  В корзину
                </button></template
              >
            </section>
          </template>
        </template>
        <p v-else>Загрузка…</p>
        <p v-if="error" role="alert" class="error">{{ error }}</p>
      </div>
    </div>
  </dialog>
</template>

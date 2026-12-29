<script setup lang="ts">
import type { YoutubeNode } from '#shared/content/doc';
import { parseYoutubeLink } from '#shared/content/youtube';

type Video = YoutubeNode['attrs'];

const props = defineProps<{ video?: Video }>();
const emit = defineEmits<{ save: [video: Video]; close: [] }>();

const dialog = useTemplateRef('dialog');

const link = ref(props.video ? 'https://youtu.be/' + props.video.id : '');
const title = ref(props.video?.title ?? '');
const horizontal = ref(props.video?.horizontal ?? true);

const parsed = computed(() => parseYoutubeLink(link.value));

watch(parsed, (next) => {
  if (next) horizontal.value = next.horizontal;
});

onMounted(() => dialog.value?.showModal());

function save() {
  if (!parsed.value) return;
  dialog.value?.close();
  emit('save', { id: parsed.value.id, title: title.value.trim(), horizontal: horizontal.value });
}
</script>

<template>
  <dialog
    ref="dialog"
    aria-label="Видео с YouTube"
    class="m-auto w-[min(30rem,92vw)] rounded-xl p-5 backdrop:bg-black/40"
    @close="emit('close')"
  >
    <form class="grid gap-4 text-base" @submit.prevent="save">
      <h2 class="text-lg font-semibold">Видео с YouTube</h2>

      <label class="field min-w-0"
        >Ссылка на видео
        <input
          v-model="link"
          autofocus
          required
          inputmode="url"
          autocomplete="off"
          placeholder="https://youtu.be/…"
          @focus="($event.target as HTMLInputElement).select()"
        />

        <span v-if="link && !parsed" class="error" role="alert"
          >Укажите ссылку на отдельное видео YouTube или Shorts.</span
        >
      </label>

      <label class="field"
        >Формат
        <select v-model="horizontal">
          <option :value="true">Горизонтальный (16:9)</option>
          <option :value="false">Вертикальный (9:16)</option>
        </select>
      </label>

      <label class="field"
        >Название видео
        <input v-model="title" placeholder="Необязательно" />
        <small>Для программ экранного доступа.</small>
      </label>

      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" class="secondary" @click="dialog?.close()">Отмена</button>
        <button class="action" :disabled="!parsed">
          {{ video ? 'Применить' : 'Вставить видео' }}
        </button>
      </div>
    </form>
  </dialog>
</template>

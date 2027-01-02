<script setup lang="ts">
import { albumOptions, mediaError, writeAlbum, type Album } from './albums';

const props = defineProps<{ albums: Album[]; album?: Album; parent?: string }>();
const emit = defineEmits<{ close: []; saved: [id: string] }>();

const ask = useConfirmation();
const title = ref(props.album?.title ?? '');
const description = ref(props.album?.description ?? '');
const parentId = ref(props.album ? props.album.parentId : props.parent || null);

const options = albumOptions(props.albums).filter((a) => a.id !== props.album?.id);

const busy = ref(false);
const error = ref('');

async function save(remove = false) {
  if (
    remove &&
    !(await ask(
      `Удалить альбом «${props.album?.title}»? Фото останутся в медиатеке. Подписи и порядок в этом альбоме будут удалены, дочерние альбомы перейдут на верхний уровень.`,
      'Удалить альбом'
    ))
  )
    return;
  busy.value = true;
  try {
    const id = await writeAlbum({
      type: remove ? 'delete' : 'save',
      id: props.album?.id,
      title: title.value,
      description: description.value,
      parentId: parentId.value
    });
    emit('saved', remove ? '' : id);
  } catch (e) {
    error.value = mediaError(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UiDialog
    :title="album ? 'Настройки альбома' : 'Новый альбом'"
    :busy
    class="w-[min(32rem,92vw)] rounded-xl"
    @close="emit('close')"
  >
    <form class="grid gap-4 p-5" @submit.prevent="save()">
      <label class="field"
        >Название<input v-model.trim="title" required maxlength="240" autofocus
      /></label>
      <label class="field"
        >Описание<textarea v-model="description" rows="3" maxlength="2000" />
      </label>

      <label class="field min-w-0"
        >Родительский альбом<select v-model="parentId">
          <option :value="null">Верхний уровень</option>
          <option v-for="a in options" :key="a.id" :value="a.id">{{ a.label }}</option>
        </select></label
      >

      <p v-if="error" role="alert" class="error">{{ error }}</p>

      <div class="flex flex-wrap gap-3">
        <button class="action" :disabled="busy || !title">Сохранить</button>
        <button type="button" class="secondary" :disabled="busy" @click="emit('close')">
          Отмена
        </button>

        <button
          v-if="album"
          type="button"
          class="ml-auto text-sm text-(--error)"
          :disabled="busy"
          @click="save(true)"
        >
          Удалить альбом
        </button>
      </div>
    </form>
  </UiDialog>
</template>

<script setup lang="ts">
import { mediaError, writeAlbum } from './albums';

const props = defineProps<{ id: string; ids: string[] }>();
const emit = defineEmits<{ close: []; removed: [] }>();

const selection = { id: props.id, ids: [...props.ids] };
const includeParent = ref(false);
const busy = ref(false);
const error = ref('');

function preview() {
  return $fetch('/api/admin/albums/removal', {
    method: 'POST',
    headers: { 'X-Editor': 'sakalou' },
    body: selection
  });
}

const plan = shallowRef<Awaited<ReturnType<typeof preview>>>();

async function load() {
  includeParent.value = false;
  error.value = '';
  try {
    plan.value = await preview();
  } catch (e) {
    error.value = mediaError(e);
  }
}

async function remove() {
  const snapshot = includeParent.value ? plan.value?.parent?.snapshot : plan.value?.snapshot;
  if (!snapshot || busy.value) return;
  busy.value = true;
  try {
    await writeAlbum({
      type: 'remove',
      ...selection,
      includeParent: includeParent.value,
      snapshot
    });
    emit('removed');
  } catch (e) {
    plan.value = undefined;
    error.value = mediaError(e);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <UiDialog
    title="Убрать фотографии"
    class="w-[min(34rem,94vw)] rounded-xl"
    :busy
    @close="emit('close')"
  >
    <div class="space-y-4 p-5 wrap-anywhere">
      <p v-if="error" role="alert" class="error">
        {{ error }}
        <button class="underline" @click="load">Проверить заново</button>
      </p>
      <p v-else-if="!plan" role="status">Проверяем альбомы…</p>
      <template v-else>
        <p>
          Убрать выбранные фотографии ({{ selection.ids.length }}) из альбома «{{ plan.title }}»?
        </p>
        <p v-if="plan.children.length">
          Они также исчезнут из вложенных альбомов «{{ plan.children.join('», «') }}».
        </p>

        <label v-if="plan.parent" class="flex cursor-pointer items-start gap-3">
          <input
            v-model="includeParent"
            type="checkbox"
            class="mt-1 size-4 shrink-0"
            :disabled="busy"
          />
          <span>Также убрать из родительского альбома «{{ plan.parent.title }}»</span>
        </label>
        <p
          v-if="includeParent && plan.parent?.others.length"
          role="alert"
          class="bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
        >
          Эти снимки также исчезнут из других подборок — «{{ plan.parent.others.join('», «') }}».
        </p>

        <p class="muted">
          В затронутых альбомах удалятся подписи и сбросятся обложки с этими снимками. Файлы и
          фотографии в статьях сохранятся.
        </p>
      </template>

      <div class="flex flex-wrap justify-end gap-3">
        <button class="secondary" :disabled="busy" @click="emit('close')">Отмена</button>
        <button class="action" :disabled="busy || !plan" @click="remove">
          {{ includeParent ? 'Убрать из указанных альбомов' : 'Убрать' }}
        </button>
      </div>
    </div>
  </UiDialog>
</template>

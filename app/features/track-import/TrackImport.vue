<script setup lang="ts">
import {
  maxSourceBytes,
  maxTracks,
  metrics,
  totals,
  type Corrections,
  type EditorTrack,
  type Metric
} from '#shared/admin/tracks';
import type { ImportResult } from './import.worker';

const files = defineModel<EditorTrack[]>('files', { required: true });
const corrections = defineModel<Corrections>('corrections', { required: true });
const date = defineModel<string>('date', { required: true });
const importing = defineModel<boolean>('importing', { required: true });
const props = defineProps<{ autoDate: boolean }>();

const ask = useConfirmation();
const input = useTemplateRef('input');

const error = ref('');
const progress = ref('');

const stats = computed(() => totals(files.value));
const firstDate = computed(() => files.value[0]?.data.date);
const estimated = computed(() => files.value.some((f) => f.name.toLowerCase().endsWith('.gpx')));

async function upload(file: File) {
  if (!/\.(fit|gpx)$/i.test(file.name) || !file.size || file.size > maxSourceBytes)
    throw Error('Выберите FIT или GPX до 20 МБ.');
  progress.value = 'Читаю ' + file.name;
  const worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
  try {
    const result = await new Promise<ImportResult>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<ImportResult>) => resolve(event.data);
      worker.onerror = () => reject(Error('Не удалось запустить обработку трека.'));
      worker.postMessage(file);
    });
    if ('error' in result) throw Error(result.error);
    progress.value = 'Сохраняю ' + file.name;
    const body = new FormData();
    body.append('source', file);
    body.append('gpx', result.gpx, 'track.gpx');
    body.append('line', result.line, 'line.json');
    body.append('data', JSON.stringify(result.data));
    const track = await $fetch('/api/admin/tracks', {
      method: 'POST',
      headers: { 'X-Editor': 'sakalou' },
      body,
      timeout: 120000,
      retry: 0
    });
    if (!track?.id) throw Error('Проверьте вход в редакцию и повторите загрузку.');
    return track;
  } finally {
    worker.terminate();
  }
}

function canReset() {
  return (
    !Object.keys(corrections.value).length ||
    ask('Изменение состава треков сбросит ручные поправки к итогам. Продолжить?', 'Продолжить')
  );
}

async function add() {
  const selected = Array.from(input.value?.files ?? []);
  if (input.value) input.value.value = '';
  if (!selected.length || importing.value) return;
  error.value = '';
  if (files.value.length + selected.length > maxTracks) {
    error.value = 'В отчёте может быть до ' + maxTracks + ' треков.';
    return;
  }
  if (!(await canReset())) return;
  importing.value = true;
  try {
    for (const file of selected) {
      const track = await upload(file);
      if (!files.value.length && track.data.date && props.autoDate) date.value = track.data.date;
      files.value = [...files.value, track];
      corrections.value = {};
    }
  } catch (e) {
    error.value =
      (e as { data?: { message?: string } }).data?.message ||
      (e instanceof Error ? e.message : 'Не удалось загрузить трек.');
  } finally {
    importing.value = false;
    progress.value = '';
  }
}

async function remove(index: number) {
  if (!(await canReset())) return;
  files.value = files.value.filter((_, i) => i !== index);
  corrections.value = {};
}

function moveUp(index: number) {
  const next = files.value.slice();
  const [item] = next.splice(index, 1);
  if (item) next.splice(index - 1, 0, item);
  files.value = next;
}

function edit(key: Metric, input: HTMLInputElement) {
  if (!input.validity.valid) {
    input.reportValidity();
    input.value = display(key);
    return;
  }
  if (input.value === '') {
    reset(key);
    input.value = stats.value[key]?.toFixed(metrics[key][2]) ?? '';
  } else corrections.value = { ...corrections.value, [key]: input.valueAsNumber };
}

function display(key: Metric) {
  return String(corrections.value[key] ?? stats.value[key]?.toFixed(metrics[key][2]) ?? '');
}

function reset(key: Metric) {
  corrections.value = Object.fromEntries(
    Object.entries(corrections.value).filter(([field]) => field !== key)
  );
}
</script>

<template>
  <section class="grid min-w-0 gap-4 pt-5">
    <div class="flex items-center justify-between">
      <h2 class="font-semibold">Треки поездки</h2>

      <button
        class="secondary"
        :disabled="importing || files.length >= maxTracks"
        @click="input?.click()"
      >
        ＋ Добавить
      </button>
    </div>

    <input ref="input" type="file" multiple hidden accept=".fit,.gpx" @change="add" />
    <p class="muted">FIT или GPX до 20 МБ. Для записи Garmin достаточно FIT.</p>
    <p v-if="progress" role="status" class="muted break-all">{{ progress }}</p>
    <p v-if="error" role="alert" class="error break-words">{{ error }}</p>

    <div v-if="files.length" class="grid min-w-0 gap-4" :inert="importing">
      <ol class="grid min-w-0 gap-3">
        <li
          v-for="(file, i) in files"
          :key="file.id"
          class="min-w-0 border-b border-(--line) pb-3 text-sm"
        >
          <div class="font-medium break-all">{{ i + 1 }}. {{ file.name }}</div>
          <div class="muted">
            {{ file.data.date ?? 'Без даты' }} · {{ file.data.distance.toFixed(2) }} км
          </div>

          <div class="mt-1 flex items-center gap-4 text-(--accent)">
            <a :href="'/api/admin/tracks/' + file.id" download>Скачать GPX</a>
            <button v-if="i" @click="moveUp(i)">↑ Выше</button>
            <button class="ml-auto text-(--error)" @click="remove(i)">Убрать</button>
          </div>
        </li>
      </ol>

      <button v-if="firstDate && date !== firstDate" class="secondary" @click="date = firstDate">
        Взять дату трека · {{ firstDate }}
      </button>

      <div>
        <h3 class="font-semibold">Статистика поездки</h3>

        <p class="muted">
          {{
            estimated
              ? 'Для GPX показатели рассчитаны по точкам.'
              : 'Время движения при отсутствии в FIT оценивается по скорости.'
          }}
          Значения можно изменить.
        </p>
      </div>

      <div v-for="([label, unit, digits], key) in metrics" :key="key">
        <label class="field"
          >{{ label }}, {{ unit }}
          <input
            type="number"
            step="any"
            :min="key === 'minAltitude' || key === 'maxAltitude' ? -12000 : 0"
            :max="key === 'minAltitude' || key === 'maxAltitude' ? 20000 : 10000000"
            :value="display(key)"
            placeholder="Нет данных"
            @change="edit(key, $event.target as HTMLInputElement)"
          />
        </label>

        <button
          v-if="corrections[key] !== undefined"
          class="text-sm text-(--accent)"
          @click="reset(key)"
        >
          ↶ Вернуть {{ stats[key]?.toFixed(digits) ?? 'исходное значение' }}
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { Geometry } from '#shared/ride';
import type { MapPhoto } from './photos';
import { useGallery } from '~/entities/photo/gallery';
const LeafletView = defineAsyncComponent(() => import('./LeafletView.vue'));
const props = defineProps<{
  category: Category;
  slug: string;
  previewIds?: string[];
  hasTrack: boolean;
  pictures: MapPhoto[];
}>();
const sidebar = inject<Ref<number>>('ride-sidebar', ref(0));
const viewport = ref(0);
const preferred = ref<number>();
const enabled = ref(true);
const wide = computed(() => !props.previewIds && viewport.value >= 1024);
const docked = computed(() => props.hasTrack && wide.value && enabled.value);
const clamp = (width: number) => Math.max(256, Math.min(width, viewport.value - 768));
const width = computed(() => clamp(preferred.value ?? viewport.value - 1024));
const fullscreen = ref(false);
const modal = useTemplateRef('modal');
const openGallery = useGallery();
const leaflet = useTemplateRef('leaflet');
const lines = shallowRef<Geometry>();
const failure = ref(false);
const key = 'sakalou:ride-map';
const controller = new AbortController();
let dragOrigin: number | undefined;
const pending = ref<number>();

function measure() {
  viewport.value = document.documentElement.clientWidth;
}
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify({ enabled: enabled.value, width: preferred.value }));
  } catch {
    /* Настройка останется на время чтения. */
  }
}
function toggle() {
  enabled.value = !enabled.value;
  persist();
}
function adjust(change: number) {
  preferred.value = clamp(width.value + change);
  persist();
}
function start(event: PointerEvent) {
  if (event.button !== 0) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  dragOrigin = event.clientX + width.value;
}
function drag(event: PointerEvent) {
  if (dragOrigin !== undefined) preferred.value = clamp(dragOrigin - event.clientX);
}
function stop() {
  dragOrigin = undefined;
  persist();
}
function sync() {
  nextTick(() => {
    leaflet.value?.resize();
    if (pending.value !== undefined && leaflet.value) {
      leaflet.value.locate(pending.value);
      pending.value = undefined;
    }
  });
}
watch(leaflet, sync);
watch([docked, width], () => {
  sidebar.value = docked.value ? width.value : 0;
});
async function load() {
  failure.value = false;
  try {
    lines.value = props.previewIds
      ? await $fetch('/api/admin/tracks/geometry', {
          method: 'POST',
          headers: { 'X-Editor': 'sakalou' },
          body: props.previewIds,
          signal: controller.signal
        })
      : await $fetch<Geometry>(
          `/api/${props.category}/${encodeURIComponent(props.slug)}/geometry`,
          {
            signal: controller.signal,
            retry: 0
          }
        );
  } catch {
    failure.value = true;
  }
}
function expand() {
  fullscreen.value = true;
  modal.value?.showModal();
  sync();
}
function close() {
  fullscreen.value = false;
  sync();
}
function locate(key: string) {
  const index = props.pictures.findIndex((p) => p.key === key);
  if (index < 0) return;
  pending.value = index;
  if (!docked.value) expand();
  else sync();
}
defineExpose({ locate });
function openPhoto(indices: number[]) {
  const pictures = indices.flatMap((i) => props.pictures[i] ?? []);
  void openGallery(pictures, fullscreen.value ? (modal.value ?? undefined) : undefined);
}
onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    enabled.value = saved?.enabled !== false;
    if (Number.isFinite(saved?.width)) preferred.value = saved.width;
  } catch {
    /* Используем стандартную ширину. */
  }
  measure();
  window.addEventListener('resize', measure);
  if (props.hasTrack) void load();
  else lines.value = [];
});
onBeforeUnmount(() => {
  controller.abort();
  window.removeEventListener('resize', measure);
  sidebar.value = 0;
});
</script>
<template>
  <div class="not-prose text-sm">
    <dialog ref="modal" aria-label="Карта поездки" class="ride-dialog" @close="close" />
    <div
      v-if="hasTrack || fullscreen"
      :class="
        docked
          ? 'fixed inset-y-0 right-0 z-30'
          : 'relative -mx-4 mb-5 h-[clamp(280px,48svh,480px)] sm:mb-6 md:mx-0'
      "
      :style="docked ? { width: width + 'px' } : undefined"
    >
      <div
        v-if="docked"
        role="separator"
        aria-label="Ширина карты"
        aria-orientation="vertical"
        :aria-valuenow="width"
        :aria-valuemax="viewport - 768"
        aria-valuemin="256"
        tabindex="0"
        class="absolute inset-y-0 right-full z-10 flex w-4 cursor-col-resize touch-none items-center justify-center hover:bg-sky-600/25 focus-visible:bg-sky-600/25"
        @pointerdown.prevent="start"
        @pointermove="drag"
        @lostpointercapture="stop"
        @keydown.left.prevent="adjust(32)"
        @keydown.right.prevent="adjust(-32)"
      >
        <span
          class="h-14 w-1 rounded-full bg-neutral-600 ring-2 ring-white dark:bg-neutral-500 dark:ring-transparent"
        />
      </div>
      <Teleport v-if="modal" :to="modal" :disabled="!fullscreen">
        <div class="relative isolate h-full w-full overflow-hidden bg-neutral-100 text-neutral-900">
          <LeafletView
            v-if="lines"
            ref="leaflet"
            :lines
            :pictures
            :inline="!docked && !fullscreen"
            @photo="openPhoto"
          />
          <div v-else class="grid h-full place-content-center gap-2 text-center" role="status">
            <template v-if="failure"
              >Не удалось загрузить трек.<button class="underline" @click="load">
                Повторить
              </button></template
            >
            <template v-else>Загружаю карту…</template>
          </div>
          <div class="absolute top-3 right-3 flex gap-2">
            <button
              v-if="wide && !fullscreen"
              class="map-action"
              :aria-label="docked ? 'Убрать карту в начало отчёта' : 'Закрепить карту справа'"
              :title="docked ? 'Убрать карту в начало отчёта' : 'Закрепить карту справа'"
              @click="toggle"
            >
              <SiteIcon :name="docked ? 'map-top' : 'map-side'" />
            </button>
            <button
              v-if="!fullscreen"
              class="map-action"
              title="Развернуть карту"
              aria-label="Развернуть карту"
              @click="expand"
            >
              <SiteIcon name="arrows-pointing-out" />
            </button>
            <button v-else class="map-action" aria-label="Закрыть карту" @click="modal?.close()">
              <SiteIcon name="x-mark" />
            </button>
          </div>
        </div>
      </Teleport>
    </div>
  </div>
</template>
<style>
.ride-dialog {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  padding: 0;
  border: 0;
  margin: 0;
}
html:has(.ride-dialog[open]) {
  overflow: hidden;
}
.ride-dialog::backdrop {
  background: #0009;
}
.map-action,
.ride-map .leaflet-top .leaflet-control:not(.leaflet-control-layers-expanded) > a {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: white;
  color: #1c3446;
  box-shadow: 0 1px 6px #0003;
  cursor: pointer;

  &:is(:hover, :focus-visible):not(.leaflet-disabled) {
    background: #e0f2fe;
  }
}
</style>

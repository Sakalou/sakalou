<script setup lang="ts">
import { groupPhotos } from './groups';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Geometry } from '#shared/ride';
import type { MapPhoto } from './photos';

const props = defineProps<{ lines: Geometry; pictures: MapPhoto[]; inline: boolean }>();
const emit = defineEmits<{ photo: [indices: number[]] }>();
const root = useTemplateRef('root');
const { maptilerKey } = useRuntimeConfig().public;
const notice = ref('');
const wheelHint = ref(false);
let hintTimer: number | undefined;
function hideWheelHint() {
  window.clearTimeout(hintTimer);
  wheelHint.value = false;
}
// Vue слушает колесо до Leaflet. Обычная прокрутка сохраняет действие браузера.
function onWheel(event: WheelEvent) {
  if (!props.inline) return;
  hideWheelHint();
  if (event.ctrlKey || event.metaKey) return;
  event.stopImmediatePropagation();
  wheelHint.value = true;
  hintTimer = window.setTimeout(hideWheelHint, 1800);
}
let map: L.Map | undefined;
let observer: ResizeObserver | undefined;
let highlighted: L.Marker | undefined;
let highlightTimer: number | undefined;
let userView = false;
const markers: L.Marker[] = [];
const photos = L.layerGroup();
const bounds = L.latLngBounds([]);
function controlIcon(name: 'plus' | 'minus' | 'layers') {
  return `<svg aria-hidden="true" width="20" height="20"><use href="/sprite.svg#${name}"/></svg>`;
}
function fit() {
  if (map && bounds.isValid()) {
    map.fitBounds(bounds, {
      paddingTopLeft: [32, 56],
      paddingBottomRight: [32, 36],
      maxZoom: 15,
      animate: false
    });
    userView = false;
  }
}
function resize() {
  if (!map) return;
  map.invalidateSize({ animate: false, debounceMoveend: true });
  if (!userView) fit();
}
function clearHighlight() {
  if (!highlighted) return;
  window.clearTimeout(highlightTimer);
  document.removeEventListener('pointerdown', clearHighlight, true);
  document.removeEventListener('keydown', clearHighlight, true);
  document.removeEventListener('scroll', clearHighlight, true);
  highlighted.getElement()?.classList.remove('chosen');
  highlighted.setZIndexOffset(0);
  highlighted = undefined;
}
function locate(index: number) {
  const marker = markers[index];
  if (!marker || !map) return;
  userView = true;
  if (!map.hasLayer(photos)) photos.addTo(map);
  clearHighlight();
  highlighted = marker;
  document.addEventListener('pointerdown', clearHighlight, true);
  document.addEventListener('keydown', clearHighlight, true);
  document.addEventListener('scroll', clearHighlight, true);
  highlightTimer = window.setTimeout(clearHighlight, 3000);
  marker.getElement()?.classList.add('chosen');
  marker.setZIndexOffset(2000);
  const point = props.pictures[index]?.position;
  if (point && !map.getBounds().contains(point))
    map.setView(point, map.getZoom(), { animate: false });
}
defineExpose({ locate, resize });
watch(() => props.inline, hideWheelHint);
onMounted(() => {
  if (!root.value) return;
  const view = L.map(root.value, {
    zoomControl: false,
    zoomAnimation: false,
    attributionControl: false
  });
  map = view;
  L.control
    .zoom({
      zoomInTitle: 'Приблизить',
      zoomOutTitle: 'Отдалить',
      zoomInText: controlIcon('plus'),
      zoomOutText: controlIcon('minus')
    })
    .addTo(view);
  L.control.attribution({ prefix: false }).addTo(view);
  // В редакции действует no-referrer. Тайлам нужен адрес сайта без пути и номера черновика.
  const tileOptions: L.TileLayerOptions = { maxZoom: 19, referrerPolicy: 'strict-origin' };
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    ...tileOptions,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(view);
  osm.on('tileerror', () => {
    notice.value = 'Не удалось загрузить часть карты.';
  });
  osm.on('tileload', () => {
    notice.value = '';
  });
  const layers: Record<string, L.TileLayer> = { Карта: osm };
  if (maptilerKey) {
    const satellite = L.tileLayer(
      'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=' +
        encodeURIComponent(maptilerKey),
      {
        ...tileOptions,
        attribution:
          '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">© MapTiler</a>'
      }
    );
    layers['Спутник'] = satellite;
    satellite.on('tileerror', () => {
      if (!view.hasLayer(satellite)) return;
      view.removeLayer(satellite);
      osm.addTo(view);
      notice.value = 'Спутниковые снимки недоступны.';
    });
    satellite.on('add', () => {
      notice.value = '';
    });
    const logo = new L.Control({ position: 'bottomleft' });
    logo.onAdd = () => {
      const a = document.createElement('a');
      a.href = 'https://www.maptiler.com/';
      a.innerHTML =
        '<img width="90" alt="MapTiler" src="https://api.maptiler.com/resources/logo.svg">';
      return a;
    };
    satellite.on('add', () => logo.addTo(view)).on('remove', () => logo.remove());
  }
  if (props.lines.length) {
    const path = L.polyline(props.lines, {
      weight: 7,
      opacity: 0.9,
      color: '#fff',
      interactive: false
    }).addTo(view);
    L.polyline(props.lines, { weight: 4, color: '#0369d0', interactive: false }).addTo(view);
    bounds.extend(path.getBounds());
    const start = props.lines[0]?.[0],
      end = props.lines.at(-1)?.at(-1);
    if (start)
      L.circleMarker(start, {
        radius: 9,
        color: 'white',
        weight: 2,
        fillColor: '#15803d',
        fillOpacity: 1
      })
        .bindTooltip('Старт')
        .addTo(view);
    if (end)
      L.circleMarker(end, {
        radius: 6,
        color: 'white',
        weight: 2,
        fillColor: '#be123c',
        fillOpacity: 1
      })
        .bindTooltip('Финиш')
        .addTo(view);
  }
  if (!props.lines.length) props.pictures.forEach((photo) => bounds.extend(photo.position));
  function refreshMarkers() {
    photos.clearLayers();
    markers.length = 0;
    const groups = groupPhotos(props.pictures.map((p) => view.project(p.position)));
    for (const indices of groups) {
      const first = indices[0]!;
      const photo = props.pictures[first]!;
      const count = indices.length;
      const title =
        count > 1 ? 'Фотографии: ' + count : photo.caption || photo.alt || 'Фото ' + (first + 1);
      const marker = L.marker(photo.position, {
        icon: L.divIcon({
          className: 'ride-camera',
          iconSize: [28, 28],
          html:
            '<svg aria-hidden="true"><use href="/sprite.svg#camera"/></svg>' +
            (count > 1 ? '<span aria-hidden="true">' + count + '</span>' : '')
        }),
        title,
        autoPanOnFocus: false,
        riseOnHover: true
      });
      marker.on('add', () => {
        marker.getElement()?.setAttribute('aria-label', title);
      });
      marker.on('click', () => emit('photo', indices));
      marker.addTo(photos);
      for (const i of indices) markers[i] = marker;
    }
  }
  view.on('zoomend', refreshMarkers);
  const overlays: Record<string, L.Layer> = {};
  if (props.pictures.length) {
    photos.addTo(view);
    overlays['Фотографии'] = photos;
  }
  if (props.pictures.length || maptilerKey) {
    const control = L.control
      .layers(maptilerKey ? layers : {}, overlays, { position: 'topleft' })
      .addTo(view);
    const button = control.getContainer()?.querySelector('a');
    if (button) button.innerHTML = controlIcon('layers');
    button?.setAttribute('title', 'Слои карты');
    button?.setAttribute('aria-label', 'Слои карты');
  }
  view.on('dragstart zoomstart', () => {
    clearHighlight();
    userView = true;
  });
  fit();
  observer = new ResizeObserver(resize);
  observer.observe(root.value);
});
onBeforeUnmount(() => {
  clearHighlight();
  hideWheelHint();
  observer?.disconnect();
  map?.remove();
});
</script>

<template>
  <div
    ref="root"
    class="ride-map absolute inset-0 isolate z-0"
    aria-label="Интерактивная карта поездки"
    @wheel.passive="onWheel"
  />
  <Transition
    enter-active-class="transition-opacity"
    leave-active-class="transition-opacity"
    enter-from-class="opacity-0"
    leave-to-class="opacity-0"
  >
    <div
      v-if="wheelHint"
      class="pointer-events-none absolute inset-x-12 bottom-10 flex justify-center"
    >
      <span class="rounded-lg bg-neutral-900/80 px-3 py-2 text-center text-sm text-white"
        >Для масштаба удерживайте ⌘ или Ctrl при прокрутке</span
      >
    </div>
  </Transition>
  <button
    class="map-action absolute right-3 bottom-9"
    title="Показать весь маршрут"
    aria-label="Показать весь маршрут"
    @click="fit"
  >
    <SiteIcon name="map-fit" />
  </button>
  <span
    v-if="notice"
    role="status"
    class="absolute bottom-16 left-2 bg-white p-2 text-xs text-neutral-800"
    >{{ notice }}</span
  >
</template>
<style>
.ride-map .leaflet-top.leaflet-left {
  display: grid;
  padding: 12px;
  gap: 8px;
}
.ride-map .leaflet-top.leaflet-left .leaflet-control {
  margin: 0;
  border: none;
  justify-self: start;
}
.ride-map .leaflet-control-zoom,
.ride-map .leaflet-control-layers:not(.leaflet-control-layers-expanded) {
  background: transparent;
  box-shadow: none;
}
.ride-map .leaflet-control-zoom {
  display: grid;
  gap: 8px;
}
.ride-map .leaflet-top .leaflet-control-zoom a.leaflet-disabled {
  color: #aaa;
  cursor: default;
}
.ride-camera {
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 2px solid white;
  color: white;
  background: #19374b;
  box-shadow: 0 1px 5px #0006;
}
.ride-camera span {
  position: absolute;
  left: 16px;
  bottom: 16px;
  min-width: 20px;
  padding: 0 4px;
  border: 1px solid white;
  border-radius: 999px;
  background: #0369a1;
  color: white;
  font: 600 12px/18px sans-serif;
  text-align: center;
}
.ride-camera svg {
  width: 16px;
  height: 16px;
}
.ride-camera.chosen,
.ride-camera:hover,
.ride-camera:focus-visible {
  background: #c2410c;
  outline: 4px solid #fb923c80;
}
</style>

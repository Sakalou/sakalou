<script setup lang="ts">
defineProps<{ label: string }>();

let frame = 0;
let speed = 0;
let toolbar: Element | null = null;

function scroll() {
  const before = window.scrollY;
  window.scrollBy(0, speed);
  frame = window.scrollY === before ? 0 : requestAnimationFrame(scroll);
}

function onDragOver(event: DragEvent) {
  // Учитываем высоту закреплённой панели, в том числе когда кнопки занимают две строки.
  const top = toolbar?.getBoundingClientRect().height ?? 0;
  const edge = 72;
  const y = event.clientY;
  const down = Math.max(0, y + edge - window.innerHeight);
  const up = Math.min(edge, Math.max(0, top + edge - y));
  speed = Math.round((down - up) / 6);
  if (!speed) pause();
  else if (!frame) frame = requestAnimationFrame(scroll);
}

function pause() {
  cancelAnimationFrame(frame);
  frame = 0;
}

function leave(event: DragEvent) {
  if (!event.relatedTarget) pause();
}

function start(event: DragEvent) {
  const handle = event.currentTarget as HTMLElement;
  toolbar = handle.closest('section')?.querySelector('[role="toolbar"]') ?? null;
  document.addEventListener('dragover', onDragOver, true);
  document.addEventListener('dragleave', leave, true);
  document.addEventListener('drop', stop, true);
  document.addEventListener('dragend', stop, true);
}

function stop() {
  document.removeEventListener('dragover', onDragOver, true);
  document.removeEventListener('dragleave', leave, true);
  document.removeEventListener('drop', stop, true);
  document.removeEventListener('dragend', stop, true);
  toolbar = null;
  pause();
}

onBeforeUnmount(stop);
</script>

<template>
  <span
    draggable="true"
    data-drag-handle
    :title="label"
    class="absolute top-0 -left-8 hidden h-9 w-8 cursor-grab items-center justify-center rounded-md text-neutral-500 opacity-0 transition-opacity select-none group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-emerald-50 hover:text-emerald-800 active:cursor-grabbing sm:flex dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-emerald-300"
    @dragstart="start"
  >
    <svg viewBox="0 0 16 24" class="pointer-events-none h-6 w-4 fill-current" aria-hidden="true">
      <g v-for="y in [5, 12, 19]" :key="y">
        <circle cx="5" :cy="y" r="1.75" />
        <circle cx="11" :cy="y" r="1.75" />
      </g>
    </svg>
  </span>
</template>

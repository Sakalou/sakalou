<script setup lang="ts" generic="T extends PostCardData">
import type { PostCardData } from './Card.vue';

const props = defineProps<{ posts: T[]; wide?: boolean; page: number; totalPages: number }>();
const grid = useTemplateRef('grid');
const container = useTemplateRef('container');
const duration = 280;

let requestedPage: number | undefined;

function scrollToGrid(list: HTMLElement, wrapper: HTMLElement) {
  list.focus({ preventScroll: true });
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    list.scrollIntoView({ block: 'start', behavior: 'instant' });
    return;
  }

  const start = window.scrollY;
  const distance =
    list.getBoundingClientRect().top - parseFloat(getComputedStyle(list).scrollMarginTop);
  if (Math.abs(distance) < 1) return;

  // До конца прокрутки сохраняем высоту, иначе короткая последняя страница вызовет скачок.
  wrapper.style.minHeight = wrapper.offsetHeight + 'px';
  const controller = new AbortController();
  const started = performance.now();
  let frame = requestAnimationFrame(step);

  function stop() {
    cancelAnimationFrame(frame);
    controller.abort();
    wrapper.style.removeProperty('min-height');
  }

  function step(now: number) {
    const t = Math.min(1, Math.max(0, now - started) / duration);
    const progress = 1 - (1 - t) ** 3;
    window.scrollTo({ top: start + distance * progress, behavior: 'instant' });
    if (t < 1) frame = requestAnimationFrame(step);
    else stop();
  }

  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(event, stop, { signal: controller.signal, passive: true });
  }
  return stop;
}

watch(
  () => props.page,
  (_, __, onCleanup) => {
    const fromPagination = requestedPage === props.page;
    requestedPage = undefined;
    if (!fromPagination || !grid.value || !container.value) return;

    const stop = scrollToGrid(grid.value, container.value);
    if (stop) onCleanup(stop);
  }
);
</script>

<template>
  <div ref="container" :class="{ 'min-h-[calc(100dvh-1rem)]': totalPages > 1 }">
    <ul
      ref="grid"
      tabindex="-1"
      class="grid scroll-mt-4 gap-4 focus:outline-none sm:grid-cols-2"
      :class="wide ? 'lg:grid-cols-3 xl:grid-cols-4' : 'md:grid-cols-3'"
    >
      <li v-for="(post, index) in posts" :key="post.category + '/' + post.slug" class="min-w-0">
        <slot :post :index>
          <PostCard
            sizes="(min-width: 1072px) 331px, (min-width: 768px) calc((100vw - 80px) / 3), (min-width: 640px) calc((100vw - 48px) / 2), calc(100vw - 32px)"
            :post
            :priority="!index"
            :eager="index < 3"
          />
        </slot>
      </li>
    </ul>

    <UiPagination :page :total-pages @navigate="requestedPage = $event" />
  </div>
</template>

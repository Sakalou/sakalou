<script setup lang="ts">
const props = defineProps<{
  page: number;
  totalPages: number;
  gridClass: string;
  label: string;
  local?: boolean;
}>();
const emit = defineEmits<{ navigate: [page: number] }>();
const grid = useTemplateRef('grid');

let requestedPage: number | undefined;

function navigate(page: number) {
  if (!props.local) requestedPage = page;
  emit('navigate', page);
}

watch(
  () => props.page,
  (page) => {
    const fromPagination = requestedPage === page;
    requestedPage = undefined;
    if (!fromPagination || !grid.value) return;

    grid.value.focus({ preventScroll: true });

    const { top } = grid.value.getBoundingClientRect();
    if (top >= 0 && top < window.innerHeight) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    grid.value.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' });
  },
  { flush: 'post' }
);
</script>

<template>
  <div>
    <ul ref="grid" tabindex="-1" class="grid scroll-mt-4 focus:outline-none" :class="gridClass">
      <slot />
    </ul>

    <UiPagination :page :total-pages :aria-label="label" :local @navigate="navigate" />
  </div>
</template>

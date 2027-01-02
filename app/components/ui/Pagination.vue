<script setup lang="ts">
import { NuxtLink } from '#components';

const props = defineProps<{ page: number; totalPages: number; local?: boolean }>();
const emit = defineEmits<{ navigate: [page: number] }>();
const route = useRoute();

const links = computed(() => pageNumbers(props.page, props.totalPages));

function target(page: number) {
  if (props.local) return { type: 'button' };
  return {
    to: { path: route.path, query: { ...route.query, page: page === 1 ? undefined : page } },
    ariaCurrentValue: 'false'
  };
}
</script>

<template>
  <nav
    v-if="totalPages > 1"
    class="mt-8 flex flex-wrap items-center justify-center gap-y-1 sm:gap-x-2"
  >
    <component
      :is="local ? 'button' : NuxtLink"
      v-if="page > 1"
      v-bind="target(page - 1)"
      aria-label="Предыдущая страница"
      class="grid size-8 place-items-center hover:text-sky-700 dark:hover:text-sky-400"
      @click.left.exact="emit('navigate', page - 1)"
    >
      <SiteIcon name="arrow-left" />
    </component>
    <span
      v-else
      role="link"
      aria-disabled="true"
      aria-label="Предыдущая страница"
      class="grid size-8 place-items-center opacity-30"
    >
      <SiteIcon name="arrow-left" />
    </span>

    <template v-for="(n, index) in links" :key="index">
      <span v-if="n === null" aria-hidden="true" class="w-5 text-center">…</span>
      <span
        v-else-if="n === page"
        aria-current="page"
        class="grid size-8 place-items-center font-semibold text-sky-700 underline underline-offset-8 dark:text-sky-400"
        >{{ n }}</span
      >
      <component
        :is="local ? 'button' : NuxtLink"
        v-else
        v-bind="target(n)"
        :aria-label="'Страница ' + n"
        class="grid h-8 min-w-8 place-items-center underline-offset-8 hover:underline"
        @click.left.exact="emit('navigate', n)"
        >{{ n }}</component
      >
    </template>
    <component
      :is="local ? 'button' : NuxtLink"
      v-if="page < totalPages"
      v-bind="target(page + 1)"
      aria-label="Следующая страница"
      class="grid size-8 place-items-center hover:text-sky-700 dark:hover:text-sky-400"
      @click.left.exact="emit('navigate', page + 1)"
    >
      <SiteIcon name="arrow-left" class="rotate-180" />
    </component>
    <span
      v-else
      role="link"
      aria-disabled="true"
      aria-label="Следующая страница"
      class="grid size-8 place-items-center opacity-30"
    >
      <SiteIcon name="arrow-left" class="rotate-180" />
    </span>
  </nav>
</template>

<script setup lang="ts">
import type { Crumb } from '~/composables/useBreadcrumbs';

defineProps<{ items: Crumb[] }>();

const linkClass = 'text-black hover:text-neutral-500 dark:text-white dark:hover:text-neutral-400';
const itemClass = "flex gap-3 after:content-['›'] last:after:content-none";
</script>

<template>
  <nav aria-label="Хлебные крошки" class="col-2">
    <ol class="flex flex-wrap gap-x-3 gap-y-1 text-sm text-neutral-500 dark:text-neutral-400">
      <li :class="itemClass">
        <NuxtLink to="/" aria-label="Главная" :class="linkClass">
          <svg class="block h-5 w-5">
            <use href="/sprite.svg#home" />
          </svg>
        </NuxtLink>
      </li>

      <li v-for="{ label, to } in items" :key="label" :class="itemClass">
        <NuxtLink v-if="to" :to="to" :class="linkClass">{{ label }}</NuxtLink>
        <span v-else aria-current="page">{{ label }}</span>
      </li>
    </ol>
  </nav>
</template>

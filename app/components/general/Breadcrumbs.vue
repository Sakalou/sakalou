<script setup lang="ts">
import type { Crumb } from '~/composables/useBreadcrumbs';

defineProps<{ items: Crumb[]; home?: { to: string; label: string } }>();

const linkClass = 'text-black hover:text-neutral-500 dark:text-white dark:hover:text-neutral-400';
const itemClass = "flex min-w-0 gap-3 wrap-anywhere after:content-['›'] last:after:content-none";
</script>

<template>
  <nav aria-label="Хлебные крошки" class="col-2">
    <ol class="flex flex-wrap gap-x-3 gap-y-1 text-sm text-neutral-500 dark:text-neutral-400">
      <li :class="itemClass">
        <NuxtLink :to="home?.to ?? '/'" :aria-label="home?.label ?? 'Главная'" :class="linkClass">
          <slot name="icon"><SiteIcon name="home" class="block" /></slot>
        </NuxtLink>
      </li>

      <li v-for="{ label, to } in items" :key="to ?? label" :class="itemClass">
        <NuxtLink v-if="to" :to="to" :class="linkClass">{{ label }}</NuxtLink>
        <span v-else aria-current="page">{{ label }}</span>
      </li>
    </ol>
  </nav>
</template>

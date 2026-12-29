<script setup lang="ts">
defineProps<{ admin?: boolean }>();
</script>

<template>
  <header class="flex w-full flex-wrap items-center justify-between gap-4 pt-4 sm:pt-6">
    <NuxtLink
      :to="admin ? '/admin' : '/'"
      :aria-label="admin ? 'Сакалоў — Редакция' : undefined"
      class="flex items-center gap-2 font-raleway"
    >
      <SiteIcon name="hat" class="h-8 w-12" />
      <span class="text-xl font-medium">Сакалоў</span>
    </NuxtLink>

    <slot />
  </header>
</template>

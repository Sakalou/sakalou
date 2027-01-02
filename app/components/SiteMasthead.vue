<script setup lang="ts">
const props = defineProps<{ admin?: boolean }>();
const route = useRoute();

function onLogoClick() {
  // При смене только query Nuxt по умолчанию сохраняет позицию прокрутки.
  if (props.admin && route.path === '/admin/rides')
    window.scrollTo({ top: 0, behavior: 'instant' });
}
</script>

<template>
  <header class="flex w-full flex-wrap items-center justify-between gap-4 pt-4 sm:pt-6">
    <NuxtLink
      :to="admin ? '/admin' : '/'"
      :aria-label="admin ? 'Сакалоў — Редакция' : undefined"
      class="flex items-center gap-2 font-raleway"
      @click.left.exact="onLogoClick"
    >
      <SiteIcon name="hat" class="h-8 w-12" />
      <span class="text-xl font-medium">Сакалоў</span>
    </NuxtLink>

    <slot />
  </header>
</template>

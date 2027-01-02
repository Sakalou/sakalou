<script setup lang="ts">
import type { Crumb } from '~/composables/useBreadcrumbs';
import EditorIcon from '~/features/editor/EditorIcon.vue';

defineProps<{ items: Crumb[] }>();
</script>

<template>
  <GeneralBreadcrumbs :items :home="{ to: '/admin', label: 'Редакция' }" class="mb-8">
    <template #icon><EditorIcon name="WrenchScrewdriver" class="block" /></template>
  </GeneralBreadcrumbs>
</template>

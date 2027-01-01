<script setup lang="ts">
defineProps<{ isAdmin: boolean }>();
</script>

<template>
  <SiteMasthead class="max-w-5xl">
    <a v-if="isAdmin" href="/admin" class="text-sm text-sky-700 hover:underline dark:text-sky-400"
      >Редакция</a
    >
  </SiteMasthead>
</template>

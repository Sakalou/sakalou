<script setup lang="ts">
useHead({ titleTemplate: (title) => (title ? `${title} | Сакалоў` : 'Сакалоў') });
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

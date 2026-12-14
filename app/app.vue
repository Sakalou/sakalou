<script setup lang="ts">
useSeoMeta({ ogSiteName: 'Сакалоў', ogLocale: 'ru_RU' });
useHead({ titleTemplate: (title) => (title ? `${title} | Сакалоў` : 'Сакалоў') });
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

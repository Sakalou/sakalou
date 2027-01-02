<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware(to) {
    const { category, ...query } = to.query;
    const section = isCategory(category) ? category : 'rides';
    return navigateTo({ path: `/admin/${section}`, query, hash: to.hash }, { replace: true });
  }
});
</script>

<template>
  <div />
</template>

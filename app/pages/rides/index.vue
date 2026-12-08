<script setup lang="ts">
const crumbs = useBreadcrumbs([{ label: CATEGORY_NAMES.rides }]);
</script>

<template>
  <div class="flex flex-col gap-y-8">
    <GeneralBreadcrumbs :items="crumbs" />

    <section>
      <h1 class="mb-5 font-raleway text-2xl font-semibold lg:text-4xl">
        {{ CATEGORY_NAMES.rides }}
      </h1>
    </section>
  </div>
</template>

<script setup lang="ts">
const { level = 1 } = defineProps<{ level?: 1 | 2 }>();
</script>

<template>
  <component
    :is="`h${level}`"
    class="font-raleway font-semibold"
    :class="level === 1 ? 'text-2xl lg:text-4xl' : 'text-xl lg:text-2xl'"
  >
    <slot />
  </component>
</template>

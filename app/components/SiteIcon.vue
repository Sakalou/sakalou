<script setup lang="ts">
defineProps<{
  name:
    | 'map-pin'
    | 'magnifying-glass-plus'
    | 'camera'
    | 'trash'
    | 'arrows-pointing-out'
    | 'x-mark'
    | 'arrow-down-tray'
    | 'pencil'
    | 'arrow-left'
    | 'arrow-up-right'
    | 'map-side'
    | 'map-top'
    | 'map-fit'
    | 'home'
    | 'hat'
    | 'sun'
    | 'moon'
    | 'computer-desktop';
}>();
</script>

<template>
  <svg aria-hidden="true" width="20" height="20"><use :href="`/sprite.svg#${name}`" /></svg>
</template>

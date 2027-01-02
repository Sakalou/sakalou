<script setup lang="ts">
defineProps<{
  name:
    | 'ArrowUturnLeft'
    | 'ArrowUturnRight'
    | 'H2'
    | 'H3'
    | 'Bold'
    | 'Italic'
    | 'Strikethrough'
    | 'ListBullet'
    | 'NumberedList'
    | 'Quote'
    | 'Minus'
    | 'Clear'
    | 'Link'
    | 'Photo'
    | 'Album'
    | 'WrenchScrewdriver'
    | 'VideoCamera'
    | 'ChevronDoubleRight'
    | 'ChevronDoubleLeft'
    | 'Folder'
    | 'ChevronRight'
    | 'ExclamationTriangle'
    | 'InformationCircle'
    | 'Plus'
    | 'MagnifyingGlass'
    | 'Check'
    | 'PencilSquare'
    | 'FloppyDisk'
    | 'ArchiveBox'
    | 'Eye'
    | 'EllipsisHorizontal'
    | 'ArrowLeft';
}>();
</script>

<template>
  <svg aria-hidden="true" width="20" height="20"><use :href="`/editor.svg#${name}`" /></svg>
</template>

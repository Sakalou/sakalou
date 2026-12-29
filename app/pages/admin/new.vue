<script setup lang="ts">
import Editor from '~/features/editor/ArticleEditor.client.vue';

definePageMeta({ layout: 'admin' });
</script>

<template>
  <div class="article-editor"><Editor /></div>
</template>

<style>
.article-editor {
  --editor-bar: 6rem;
  --editor-top: var(--editor-bar);
}
@media (width >= 64rem) {
  .article-editor {
    --editor-bar: 3.75rem;
  }
}
.article-editor:has(.editor-alerts) {
  --editor-top: calc(var(--editor-bar) + 4rem);
}
</style>

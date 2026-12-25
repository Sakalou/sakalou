<script setup lang="ts">
useSeoMeta({ robots: 'noindex,nofollow', referrer: 'no-referrer', title: 'Редакция' });
</script>
<template>
  <div class="studio min-h-screen bg-[#f6f7f4] text-[#202b27]">
    <header class="border-b border-[#dde3de] bg-white">
      <div
        class="mx-auto flex max-w-[1350px] flex-wrap items-center justify-between gap-4 px-5 py-4 md:px-10"
      >
        <NuxtLink to="/admin" class="flex items-center gap-3 font-raleway text-xl font-bold"
          ><svg class="h-7 w-11" aria-hidden="true"><use href="/sprite.svg#hat" /></svg>Сакалоў
          <span
            class="hidden border-l border-gray-300 pl-3 font-ibm-plex-sans text-sm font-normal text-gray-500 sm:block"
            >Редакция</span
          ></NuxtLink
        >
        <nav aria-label="Редакция" class="flex flex-wrap gap-4 text-sm font-medium">
          <NuxtLink to="/admin" exact-active-class="text-[#176149] underline underline-offset-4"
            >Публикации</NuxtLink
          >
          <NuxtLink
            to="/admin/media"
            exact-active-class="text-[#176149] underline underline-offset-4"
            >Медиатека</NuxtLink
          >
          <a href="/" target="_blank" rel="noopener">Открыть сайт ↗</a>
        </nav>
      </div>
    </header>
    <main class="mx-auto max-w-[1350px] px-5 py-7 md:px-10 md:py-10"><slot /></main>
  </div>
</template>
<style>
.studio {
  color-scheme: light;
  --green: #176149;
  --line: #dce2de;
}
.studio button,
.studio summary {
  cursor: pointer;
}
.studio :focus-visible {
  outline: 2px solid #228a6a;
  outline-offset: 3px;
}
.studio .action,
.studio .secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  border: 1px solid var(--line);
  border-radius: 0.55rem;
  background: white;
  padding: 0.6rem 1rem;
  font-weight: 500;
  font-size: 0.92rem;
  line-height: 1.4;
}
.studio .action {
  background: var(--green);
  color: white;
  border-color: var(--green);
}
.studio .action:hover {
  background: #124a38;
}
.studio .secondary:hover {
  background: #f0f5f2;
}
.studio button:disabled {
  opacity: 0.5;
  cursor: default;
}
.studio .panel {
  border: 1px solid var(--line);
  border-radius: 0.9rem;
  background: white;
}
.studio .field {
  display: grid;
  gap: 0.35rem;
  font-size: 0.87rem;
  font-weight: 500;
}
.studio .field small {
  color: #5d7067;
  font-weight: 400;
  font-size: 0.78rem;
}
.studio .field :is(input:not([type='checkbox']), textarea, select) {
  border: 1px solid #cfd9d3;
  border-radius: 0.5rem;
  padding: 0.55rem 0.7rem;
  width: 100%;
  min-width: 0;
  background: #fff;
  color: #1b2822;
  font-weight: 400;
  font-size: 0.95rem;
}
.studio input[type='checkbox'] {
  accent-color: var(--green);
}
.studio .muted {
  color: #5d7067;
  font-size: 0.88rem;
}
.studio .error {
  color: #922f1e;
  font-size: 0.93rem;
}
</style>

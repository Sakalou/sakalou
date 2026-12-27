<script setup lang="ts">
useSeoMeta({ robots: 'noindex,nofollow', referrer: 'no-referrer', title: 'Редакция' });
</script>
<template>
  <div class="studio mx-auto flex w-full max-w-[1350px] grow flex-col gap-y-12 px-5 md:px-10">
    <SiteMasthead admin>
      <nav
        aria-label="Редакция"
        class="flex flex-wrap gap-4 text-sm font-medium text-[#202b27] dark:text-neutral-100"
      >
        <NuxtLink to="/admin" exact-active-class="text-(--accent) underline underline-offset-4"
          >Публикации</NuxtLink
        >
        <NuxtLink
          to="/admin/media"
          exact-active-class="text-(--accent) underline underline-offset-4"
          >Медиатека</NuxtLink
        >
        <a href="/" target="_blank" rel="noopener">Открыть сайт ↗</a>
      </nav>
    </SiteMasthead>
    <main class="grow text-[#202b27] dark:text-neutral-100"><slot /></main>
    <AppFooter admin />
  </div>
</template>
<style>
.studio {
  color-scheme: light;
  --accent: #176149;
  --surface: white;
  --muted: #5d7067;
  --field-line: #cfd9d3;
  --error: #922f1e;
  --hover: #f0f5f2;
  --line: #dce2de;
}
.dark .studio {
  color-scheme: dark;
  --accent: #6ee7b7;
  --surface: var(--color-neutral-800);
  --muted: var(--color-neutral-300);
  --field-line: var(--color-neutral-500);
  --error: var(--color-red-300);
  --hover: var(--color-neutral-700);
  --line: var(--color-neutral-700);
}
.studio dialog {
  background: var(--surface);
  color: inherit;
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
  background: var(--surface);
  padding: 0.6rem 1rem;
  font-weight: 500;
  font-size: 0.92rem;
  line-height: 1.4;
}
.studio .action {
  background: #176149;
  color: white;
  border-color: #176149;
}
.studio .action:hover {
  background: #124a38;
}
.studio .secondary:hover {
  background: var(--hover);
}
.studio button:disabled {
  opacity: 0.5;
  cursor: default;
}
.studio .panel {
  border: 1px solid var(--line);
  border-radius: 0.9rem;
  background: var(--surface);
}
.studio .field {
  display: grid;
  gap: 0.35rem;
  font-size: 0.87rem;
  font-weight: 500;
}
.studio .field small {
  color: var(--muted);
  font-weight: 400;
  font-size: 0.78rem;
}
.studio .field :is(input:not([type='checkbox']), textarea, select) {
  border: 1px solid var(--field-line);
  border-radius: 0.5rem;
  padding: 0.55rem 0.7rem;
  width: 100%;
  min-width: 0;
  background: var(--surface);
  color: inherit;
  font-weight: 400;
  font-size: 0.95rem;
}
.studio input[type='checkbox'] {
  accent-color: #176149;
}
.studio .muted {
  color: var(--muted);
  font-size: 0.88rem;
}
.studio .error {
  color: var(--error);
  font-size: 0.93rem;
}
</style>

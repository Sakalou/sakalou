<script setup lang="ts">
const confirmation = provideConfirmation();

useSeoMeta({ robots: 'noindex,nofollow', referrer: 'no-referrer', title: 'Редакция' });
</script>

<template>
  <div class="studio mx-auto flex w-full max-w-[1440px] grow flex-col gap-y-12 px-4 md:px-6">
    <SiteMasthead admin>
      <nav
        aria-label="Редакция"
        class="flex flex-wrap gap-4 text-sm font-medium text-neutral-950 dark:text-neutral-100"
      >
        <NuxtLink
          v-for="category in CATEGORIES"
          :key="category"
          :to="`/admin/${category}`"
          exact-active-class="text-(--accent) underline underline-offset-4"
          >{{ CATEGORY_NAMES[category] }}</NuxtLink
        >

        <NuxtLink
          to="/admin/media"
          exact-active-class="text-(--accent) underline underline-offset-4"
          >Альбомы</NuxtLink
        >

        <a href="/" target="_blank" rel="noopener">Открыть сайт ↗</a>
      </nav>
    </SiteMasthead>

    <main class="grow text-neutral-950 dark:text-neutral-100"><slot /></main>

    <UiDialog
      v-if="confirmation"
      title="Подтверждение"
      aria-describedby="confirmation-message"
      class="w-[min(28rem,92vw)] rounded-xl"
      @close="confirmation.resolve(false)"
    >
      <div class="space-y-5 p-5">
        <p id="confirmation-message" class="wrap-anywhere">{{ confirmation.message }}</p>
        <div class="flex flex-wrap justify-end gap-3">
          <button type="button" class="secondary" autofocus @click="confirmation.resolve(false)">
            Отмена
          </button>
          <button type="button" class="action" @click="confirmation.resolve(true)">
            {{ confirmation.action }}
          </button>
        </div>
      </div>
    </UiDialog>

    <footer aria-hidden="true" class="h-12 sm:h-14" />
  </div>
</template>

<style>
.studio > main:has(.article-editor) ~ footer {
  display: none;
}
.studio {
  color-scheme: light;
  --accent: var(--color-sky-700);
  --action: var(--color-neutral-900);
  --action-text: white;
  --surface: white;
  --muted: var(--color-neutral-600);
  --field-line: var(--color-neutral-300);
  --error: #922f1e;
  --hover: var(--color-neutral-100);
  --line: var(--color-neutral-200);
}
.dark .studio {
  color-scheme: dark;
  --accent: var(--color-sky-400);
  --action: var(--color-neutral-100);
  --action-text: var(--color-neutral-900);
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
  outline: 2px solid var(--color-sky-500);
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
  background: var(--action);
  color: var(--action-text);
  border-color: var(--action);
}
.studio .action:hover {
  opacity: 0.85;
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
  accent-color: var(--accent);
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

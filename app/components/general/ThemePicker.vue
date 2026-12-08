<script setup lang="ts">
type Theme = 'system' | 'light' | 'dark';

const THEMES: { value: Theme; icon: string }[] = [
  { value: 'system', icon: 'computer-desktop' },
  { value: 'light', icon: 'sun' },
  { value: 'dark', icon: 'moon' }
];

const selected = ref<Theme>('system');
let ready = false;

function apply(theme: Theme) {
  if (theme === 'system') localStorage.removeItem('theme');
  else localStorage.theme = theme;

  document.documentElement.classList.toggle(
    'dark',
    theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  );
}

onMounted(() => {
  if (localStorage.theme === 'light' || localStorage.theme === 'dark') {
    selected.value = localStorage.theme;
  }
  ready = true;
});

watch(selected, (theme) => {
  if (ready) apply(theme);
});
</script>

<template>
  <div class="flex self-center rounded-full bg-neutral-100 p-0.5 dark:bg-neutral-800">
    <label
      v-for="{ value, icon } in THEMES"
      :key="value"
      class="flex h-7 w-7 items-center justify-center rounded-full border text-neutral-700 dark:text-neutral-200"
      :class="
        value === selected
          ? 'border-neutral-300 bg-white dark:border-neutral-600 dark:bg-neutral-900'
          : 'cursor-pointer border-transparent'
      "
    >
      <input v-model="selected" name="theme" type="radio" class="hidden" :value="value" />
      <svg class="block h-5 w-5">
        <use :href="`/sprite.svg#${icon}`" />
      </svg>
    </label>
  </div>
</template>

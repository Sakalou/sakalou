<script setup lang="ts">
type Theme = 'system' | 'light' | 'dark';

const THEMES: { value: Theme; icon: string; label: string }[] = [
  { value: 'system', icon: 'computer-desktop', label: 'Как в системе' },
  { value: 'light', icon: 'sun', label: 'Светлая' },
  { value: 'dark', icon: 'moon', label: 'Тёмная' }
];

const selected = ref<Theme>('system');

onMounted(() => {
  const preference = window.matchMedia('(prefers-color-scheme: dark)');

  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') selected.value = saved;
  } catch {
    // Без доступа к хранилищу тема действует в текущем окне.
  }

  function apply() {
    document.documentElement.classList.toggle(
      'dark',
      selected.value === 'dark' || (selected.value === 'system' && preference.matches)
    );
  }

  apply();
  preference.addEventListener('change', apply);
  onBeforeUnmount(() => preference.removeEventListener('change', apply));

  watch(selected, (theme) => {
    apply();
    try {
      if (theme === 'system') localStorage.removeItem('theme');
      else localStorage.setItem('theme', theme);
    } catch {
      // Настройка останется в памяти до перезагрузки.
    }
  });
});
</script>

<template>
  <fieldset class="flex self-center rounded-full bg-neutral-100 p-0.5 dark:bg-neutral-800">
    <legend class="sr-only">Тема оформления</legend>
    <label
      v-for="{ value, icon, label } in THEMES"
      :key="value"
      :title="label"
      class="flex h-7 w-7 items-center justify-center rounded-full border text-neutral-700 focus-within:ring-2 focus-within:ring-sky-500 dark:text-neutral-200"
      :class="
        value === selected
          ? 'border-neutral-300 bg-white dark:border-neutral-600 dark:bg-neutral-900'
          : 'cursor-pointer border-transparent'
      "
    >
      <input
        v-model="selected"
        name="theme"
        type="radio"
        class="sr-only"
        :aria-label="label"
        :value="value"
      />
      <svg aria-hidden="true" class="block h-5 w-5">
        <use :href="`/sprite.svg#${icon}`" />
      </svg>
    </label>
  </fieldset>
</template>

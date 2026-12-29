<script setup lang="ts">
import type { NuxtError } from '#app';

const props = defineProps<{ error: NuxtError }>();

const status = computed(() => props.error.statusCode ?? 500);
const title = computed(() => pageErrorTitle(status.value));

useSeoMeta({ title: () => title.value + ' | Сакалоў', robots: 'noindex' });

function retry() {
  window.location.reload();
}
</script>

<template>
  <NuxtLayout name="default">
    <section class="flex flex-col items-start gap-5">
      <p class="text-neutral-500 dark:text-neutral-400">Ошибка {{ status }}</p>
      <PageTitle>{{ title }}</PageTitle>
      <p v-if="status === 404">
        Проверьте адрес или найдите публикацию в разделе велоотчётов или блога.
      </p>
      <p v-else-if="status >= 500 || status === 429">Попробуйте открыть страницу чуть позже.</p>

      <div class="flex flex-wrap gap-5">
        <button
          v-if="status >= 500 && status < 600"
          type="button"
          class="cursor-pointer text-sky-700 underline underline-offset-4 dark:text-sky-300"
          @click="retry"
        >
          Попробовать снова
        </button>

        <NuxtLink
          v-for="link in [
            { to: '/', label: 'Главная' },
            { to: '/rides', label: CATEGORY_NAMES.rides },
            { to: '/blog', label: CATEGORY_NAMES.blog }
          ]"
          :key="link.to"
          :to="link.to"
          class="text-sky-700 underline underline-offset-4 dark:text-sky-300"
        >
          {{ link.label }}
        </NuxtLink>
      </div>
    </section>
  </NuxtLayout>
</template>

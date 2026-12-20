<script setup lang="ts">
import { Photo } from '~/entities/photo';
definePageMeta({ layout: 'admin' });
const { data: drafts, error, pending } = await useFetch('/api/admin/posts', { server: false });
const { data: published } = await useFetch('/api/posts', { server: false });
const tab = ref<'all' | 'draft' | 'published'>('all');
const query = ref('');
const rows = computed(() =>
  [
    ...(drafts.value ?? []).map((d) => ({ ...d, coverPhoto: undefined, draft: true })),
    ...(published.value ?? []).map((p) => ({ ...p, id: 0, draft: false }))
  ].filter(
    (p) =>
      (tab.value === 'all' || p.draft === (tab.value === 'draft')) &&
      p.title.toLowerCase().includes(query.value.toLowerCase())
  )
);
</script>
<template>
  <div>
    <div class="mb-7 flex flex-wrap items-center justify-between gap-4">
      <h1 class="font-raleway text-3xl font-bold md:text-4xl">Публикации</h1>
      <NuxtLink class="action" to="/admin/new"
        ><span aria-hidden="true">＋</span> Новая статья</NuxtLink
      >
    </div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-4">
      <div class="flex gap-4 text-sm sm:gap-6">
        <button
          v-for="(label, key) in { all: 'Все', draft: 'Черновики', published: 'На сайте' }"
          :key="key"
          class="border-b-2 py-2 font-medium"
          :class="
            tab === key ? 'border-[#176149] text-[#176149]' : 'border-transparent text-gray-500'
          "
          :aria-pressed="tab === key"
          @click="tab = key"
        >
          {{ label }}
          <span class="ml-1 text-xs">{{
            key === 'draft'
              ? drafts?.length
              : key === 'published'
                ? published?.length
                : (drafts?.length ?? 0) + (published?.length ?? 0)
          }}</span>
        </button>
      </div>
      <label class="field"
        ><input
          v-model="query"
          type="search"
          aria-label="Поиск по названию"
          placeholder="Поиск по названию"
      /></label>
    </div>
    <p v-if="error" class="error">
      Не удалось загрузить черновики. Обновите страницу для повторного входа.
    </p>
    <div class="panel divide-y divide-[#e3e8e4]">
      <p v-if="!rows.length" class="muted p-8">
        {{ pending ? 'Загрузка…' : 'Нет подходящих записей' }}
      </p>
      <a
        v-for="p in rows"
        :key="p.category + p.slug"
        :href="p.draft ? '/admin/new?draft=' + p.id : '/' + p.category + '/' + p.slug"
        class="flex items-center gap-3 px-4 py-4 hover:bg-[#f9fbfa] sm:gap-6 sm:px-6"
      >
        <Photo
          v-if="p.coverPhoto"
          :photo="p.coverPhoto"
          sizes="96px"
          fit="cover"
          alt=""
          class="aspect-4/3 w-16 shrink-0 overflow-hidden rounded-lg sm:w-24"
        />
        <span
          v-else
          class="grid aspect-4/3 w-16 shrink-0 place-items-center rounded-lg bg-[#edf1ee] text-xl text-[#59766b] sm:w-24"
          >✎</span
        >
        <div class="min-w-0 grow">
          <div class="font-medium sm:text-lg">{{ p.title }}</div>
          <div class="muted mt-1">{{ CATEGORY_NAMES[p.category] }} · {{ formatDate(p.date) }}</div>
        </div>
        <span v-if="p.draft" class="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-900"
          >Черновик</span
        ><span class="muted">{{ p.draft ? '→' : '↗' }}</span>
      </a>
    </div>
  </div>
</template>

<script setup lang="ts">
import { linkLabel, isTrackUrl } from '#shared/trackLinks';
import { metrics } from '#shared/admin/tracks';

const props = defineProps<{ post: Post; preview?: boolean }>();

const rows = computed(() =>
  Object.entries(metrics).flatMap(([key, [label, unit, digits]]) => {
    const value = props.post.stats?.[key as keyof typeof metrics];
    return value == null
      ? []
      : [
          {
            label,
            unit,
            value: value.toLocaleString('ru-RU', {
              minimumFractionDigits: digits,
              maximumFractionDigits: digits
            })
          }
        ];
  })
);

const links = computed(() => props.post.trackLinks.filter((link) => isTrackUrl(link.url)));
</script>

<template>
  <section
    class="not-prose mt-12 max-w-3xl border-t border-neutral-200 pt-6 dark:border-neutral-700"
    aria-label="Данные поездки"
  >
    <template v-if="rows.length">
      <h2 class="font-raleway text-2xl font-semibold">Статистика поездки</h2>

      <dl class="my-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        <div v-for="row in rows" :key="row.label" class="flex flex-col-reverse justify-end gap-1">
          <dt class="text-sm leading-5 text-neutral-500 dark:text-neutral-400">{{ row.label }}</dt>
          <dd class="text-2xl font-medium whitespace-nowrap tabular-nums">
            {{ row.value }} <span class="text-base font-normal">{{ row.unit }}</span>
          </dd>
        </div>
      </dl>
    </template>

    <div class="flex flex-wrap items-center gap-x-6 gap-y-3 text-base">
      <a
        v-if="post.stats && !preview"
        :href="`/api/${post.category}/${encodeURIComponent(post.slug)}/gpx`"
        download
        class="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 font-medium text-white hover:bg-sky-800"
      >
        <SiteIcon name="arrow-down-tray" />Скачать GPX</a
      >

      <a
        v-for="(link, i) in links"
        :key="i"
        :href="link.url"
        target="_blank"
        rel="noopener external"
        class="text-sky-700 underline underline-offset-4 hover:no-underline dark:text-sky-400"
        >{{ link.label.trim() || linkLabel(link.url) }}
        <SiteIcon name="arrow-up-right" class="inline size-4"
      /></a>
    </div>
  </section>
</template>

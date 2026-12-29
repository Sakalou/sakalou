<script setup lang="ts">
import { linkLabel, type TrackLink } from '#shared/trackLinks';

const links = defineModel<TrackLink[]>({ required: true });

function update(index: number, patch: Partial<TrackLink>) {
  links.value = links.value.map((link, i) => (i === index ? { ...link, ...patch } : link));
}

function move(index: number) {
  const copy = links.value.slice();
  copy.splice(index - 1, 0, ...copy.splice(index, 1));
  links.value = copy;
}
</script>

<template>
  <fieldset class="min-w-0 space-y-4 pb-5">
    <h2 class="font-semibold">Ссылки на трек</h2>

    <div v-for="(link, i) in links" :key="i" class="space-y-2 border-b border-(--line) pb-3">
      <label class="field"
        >Адрес<input
          type="url"
          :value="link.url"
          maxlength="2048"
          placeholder="https://"
          @input="update(i, { url: ($event.target as HTMLInputElement).value.trim() })"
      /></label>

      <label class="field"
        >Название<input
          :value="link.label"
          maxlength="100"
          :placeholder="linkLabel(link.url) || 'Название сервиса'"
          @input="update(i, { label: ($event.target as HTMLInputElement).value })"
      /></label>

      <div class="flex gap-4 text-sm">
        <button v-if="i" type="button" class="underline" @click="move(i)">Выше</button>
        <button type="button" class="underline" @click="links = links.filter((_, n) => n !== i)">
          Убрать
        </button>
      </div>
    </div>

    <button type="button" class="secondary" @click="links = [...links, { url: '', label: '' }]">
      Добавить ссылку
    </button>
  </fieldset>
</template>

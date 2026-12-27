<script setup lang="ts">
defineProps<{ admin?: boolean }>();

const SOCIALS = [
  { label: 'Телеграм-канал', href: 'https://t.me/sakalounotes', handle: '@sakalounotes' },
  { label: 'Инстаграм', href: 'https://www.instagram.com/sakalou/', handle: '@sakalou' }
];
</script>

<template>
  <footer :class="{ 'max-w-5xl': !admin }" class="w-full pb-4 text-sm sm:pb-6">
    <div
      class="flex flex-wrap items-start gap-x-8 gap-y-4"
      :class="admin ? 'justify-end' : 'justify-between'"
    >
      <ul v-if="!admin">
        <li v-for="{ label, href, handle } in SOCIALS" :key="href">
          {{ label }}: <TextLink :to="href" target="_blank">{{ handle }}</TextLink>
        </li>
      </ul>

      <GeneralThemePicker />
    </div>
  </footer>
</template>

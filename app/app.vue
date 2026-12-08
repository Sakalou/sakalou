<script setup lang="ts">
useHead({ titleTemplate: (title) => (title ? `${title} | Сакалоў` : 'Сакалоў') });

const linkClass = 'text-sky-600 underline underline-offset-4 hover:no-underline dark:text-sky-300';
</script>

<template>
  <div class="mx-auto flex w-full grow flex-col items-center gap-y-12 px-4">
    <header class="w-full max-w-5xl pt-4 sm:pt-6">
      <NuxtLink to="/" class="flex items-center gap-2 justify-self-start font-raleway">
        <svg class="h-8 w-12">
          <use href="/sprite.svg#hat" />
        </svg>
        <span class="text-xl font-medium">Сакалоў</span>
      </NuxtLink>
    </header>

    <main class="flex w-full max-w-5xl grow flex-col gap-y-8">
      <NuxtPage />
    </main>

    <footer class="w-full max-w-5xl pb-4 text-sm sm:pb-6">
      <div class="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <ul>
          <li>
            Телеграм-канал:
            <a href="https://t.me/sakalounotes" target="_blank" :class="linkClass">@sakalounotes</a>
          </li>
          <li>
            Инстаграм:
            <a href="https://www.instagram.com/sakalou/" target="_blank" :class="linkClass"
              >@sakalou</a
            >
          </li>
        </ul>

        <GeneralThemePicker />
      </div>
    </footer>
  </div>
</template>

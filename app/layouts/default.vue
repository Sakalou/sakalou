<script setup lang="ts">
const { umamiWebsiteId, cloudflareBeaconToken } = useRuntimeConfig().public;

if (!import.meta.dev && useRequestURL().hostname === 'sakalou.by') {
  // Оба счётчика сами отслеживают переходы Nuxt через History API.
  if (umamiWebsiteId) {
    useHead({
      script: [
        {
          src: 'https://cloud.umami.is/script.js',
          defer: true,
          'data-website-id': umamiWebsiteId,
          'data-exclude-hash': 'true'
        }
      ]
    });
  }
  if (cloudflareBeaconToken) {
    useHead({
      script: [
        {
          src: 'https://static.cloudflareinsights.com/beacon.min.js',
          type: 'module',
          tagPosition: 'bodyClose',
          'data-cf-beacon': JSON.stringify({ token: cloudflareBeaconToken })
        }
      ]
    });
  }
}
</script>

<template>
  <div class="mx-auto flex w-full grow flex-col items-center gap-y-12 px-4">
    <AppHeader />

    <main class="flex w-full max-w-5xl grow flex-col gap-y-8">
      <slot />
    </main>

    <AppFooter />
  </div>
</template>

<template>
  <div class="mx-auto flex w-full grow flex-col items-center gap-y-12 px-4">
    <AppHeader />

    <main class="flex w-full max-w-5xl grow flex-col gap-y-8">
      <slot />
    </main>

    <AppFooter />
  </div>
</template>

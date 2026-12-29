<script setup lang="ts">
const isAdmin = ref(false);

let request: AbortController | undefined;

async function checkSession() {
  if (document.hidden) return;
  request?.abort();
  const controller = new AbortController();
  request = controller;
  try {
    // Access отправляет гостей на вход. Не переходим по редиректу с публичной страницы.
    const response = await fetch('/api/admin/session', {
      redirect: 'manual',
      cache: 'no-store',
      signal: controller.signal
    });
    if (!controller.signal.aborted) isAdmin.value = response.status === 204;
  } catch {
    if (!controller.signal.aborted) isAdmin.value = false;
  }
}

onMounted(() => {
  void checkSession();
  document.addEventListener('visibilitychange', checkSession);
});

onBeforeUnmount(() => {
  request?.abort();
  document.removeEventListener('visibilitychange', checkSession);
});
</script>

<template>
  <SiteMasthead class="max-w-5xl">
    <a v-if="isAdmin" href="/admin" class="text-sm text-sky-700 hover:underline dark:text-sky-400"
      >Редакция</a
    >
  </SiteMasthead>
</template>

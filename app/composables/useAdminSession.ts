export function useAdminSession() {
  const isAdmin = ref(false);

  let request: AbortController | undefined;

  async function checkSession() {
    if (document.hidden) return;
    request?.abort();
    isAdmin.value = false;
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

  return readonly(isAdmin);
}

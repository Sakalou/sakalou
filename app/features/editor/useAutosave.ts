import type { ArticleForm } from '#shared/admin/article';

const delay = 5000;

export function useAutosave(
  form: ArticleForm,
  ready: Ref<boolean>,
  busy: Ref<boolean>,
  hasDraft: Ref<boolean>,
  importing: Ref<boolean>
) {
  const ask = useConfirmation();
  const router = useRouter();

  const dirty = ref(false);
  const saving = ref(false);
  const conflict = ref(false);
  const problem = ref('');
  const savedAt = ref('');

  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Promise<void> | undefined;
  let sendingGeneration = 0;
  let leaving = false;
  let disposed = false;
  let retryDelay = delay;
  const creationId = crypto.randomUUID();

  function schedule(ms = delay) {
    clearTimeout(timer);
    if (!disposed && !conflict.value) timer = setTimeout(() => void flush(), ms);
  }

  // Tiptap заменяет body целиком. Служебные id и editorRevision приходят от сервера.
  const fields = (Object.keys(form) as (keyof ArticleForm)[]).filter(
    (key) => key !== 'id' && key !== 'editorRevision'
  );

  watch(
    fields.map((key) => () => form[key]),
    () => {
      if (!ready.value || disposed) return;
      generation++;
      dirty.value = true;
      if (!conflict.value) {
        problem.value = '';
        schedule();
      }
    },
    { flush: 'sync' }
  );

  async function write(): Promise<void> {
    if (!navigator.onLine) {
      problem.value = 'Нет соединения. Правки ещё не сохранены. Оставьте вкладку открытой.';
      return;
    }
    sendingGeneration = generation;
    const body = { ...form, publish: false, creationId: form.id ? undefined : creationId };
    saving.value = true;
    problem.value = '';
    try {
      const result = await $fetch('/api/admin/posts', {
        method: 'POST',
        headers: { 'X-Editor': 'sakalou' },
        body,
        retry: 0,
        timeout: 20000
      });
      if (!result?.id || !result.editorRevision) {
        problem.value = 'Повторите вход в редакцию в другой вкладке и сохраните черновик.';
        return;
      }
      if (disposed) return;
      form.id = result.id;
      form.editorRevision = result.editorRevision;
      hasDraft.value = true;
      retryDelay = delay;
      // После потери ответа на создание сервер мог подтвердить более ранний снимок.
      dirty.value = sendingGeneration !== generation || result.replayed;

      savedAt.value = new Date().toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      if (!body.id && !leaving) await router.replace({ query: { draft: result.id } });
      if (!body.id && result.replayed && !disposed && sendingGeneration === generation) {
        await write();
      }
    } catch (e) {
      const { statusCode, data } = e as {
        statusCode?: number;
        data?: { message?: string; data?: { code?: string } };
      };
      if (statusCode === 409 && data?.data?.code === 'revision') {
        conflict.value = true;
        clearTimeout(timer);
        problem.value =
          'Запись изменилась в другой вкладке. Автосохранение остановлено. Скопируйте правки перед обновлением страницы.';
      } else if (statusCode === 401 || statusCode === 403) {
        problem.value = 'Повторите вход в редакцию в другой вкладке и сохраните черновик.';
      } else if (!statusCode || statusCode >= 500 || statusCode === 429) {
        problem.value =
          'Черновик не сохранён. Повторим попытку автоматически. Оставьте вкладку открытой.';
        if (sendingGeneration === generation) {
          schedule(retryDelay);
          retryDelay = Math.min(retryDelay * 2, 60000);
        }
      } else {
        problem.value = data?.message || 'Проверьте поля черновика.';
      }
    } finally {
      saving.value = false;
    }
  }

  // Таймер и ручное сохранение могут сработать во время предыдущего запроса.
  async function flush(): Promise<void> {
    const target = generation;
    if (pending) {
      if (target === sendingGeneration) return pending;
      await pending;
    }
    if (disposed || busy.value || conflict.value || !dirty.value) return;
    if (target !== generation && !leaving) return;
    if (pending) return pending;
    clearTimeout(timer);
    pending = write().finally(() => {
      pending = undefined;
    });
    return pending;
  }

  function shortcut(event: KeyboardEvent) {
    if (
      !(event.ctrlKey || event.metaKey) ||
      event.code !== 'KeyS' ||
      event.altKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    if (!event.repeat) void flush();
  }

  function warn(event: BeforeUnloadEvent) {
    if (dirty.value || importing.value) {
      event.preventDefault();
      event.returnValue = true;
    }
  }

  function online() {
    if (dirty.value) void flush();
  }

  function visibility() {
    if (document.hidden && dirty.value) void flush();
  }

  onMounted(() => {
    window.addEventListener('keydown', shortcut);
    window.addEventListener('beforeunload', warn);
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', visibility);
  });

  onBeforeUnmount(() => {
    disposed = true;
    clearTimeout(timer);
    window.removeEventListener('keydown', shortcut);
    window.removeEventListener('beforeunload', warn);
    window.removeEventListener('online', online);
    document.removeEventListener('visibilitychange', visibility);
  });

  onBeforeRouteLeave(async () => {
    if (busy.value || importing.value) return false;
    if (!dirty.value) return true;
    leaving = true;
    try {
      await flush();
      if (!dirty.value) return true;
      if (await ask('Изменения не сохранены. Выйти и потерять их?', 'Выйти')) return true;
      if (form.id) void router.replace({ query: { draft: form.id } });
      return false;
    } finally {
      leaving = false;
    }
  });

  function published() {
    clearTimeout(timer);
    savedAt.value = '';
    retryDelay = delay;
    dirty.value = false;
    problem.value = '';
  }

  return { dirty, saving, conflict, problem, savedAt, flush, published };
}

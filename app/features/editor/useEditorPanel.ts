const tabs = { article: 'Статья', photos: 'Фото', tracks: 'Треки' };

type Tab = keyof typeof tabs;

export function useEditorPanel() {
  const tab = ref<Tab>('article');
  const collapsed = ref(false);
  const width = ref(360);
  const desktop = ref(false);

  const key = 'sakalou:editor:panel';

  function resize(value: number) {
    width.value = Math.max(280, Math.min(700, Math.round(value)));
  }

  onMounted(() => {
    const media = window.matchMedia('(min-width: 1024px)');

    function sync() {
      desktop.value = media.matches;
    }

    sync();
    media.addEventListener('change', sync);
    onBeforeUnmount(() => media.removeEventListener('change', sync));
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
      if (Object.hasOwn(tabs, saved.tab)) tab.value = saved.tab;
      if (Number.isFinite(saved.width)) resize(saved.width);
      collapsed.value = saved.collapsed === true;
    } catch {
      /* Хранилище недоступно. */
    }
  });

  watch([tab, width, collapsed], () => {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ tab: tab.value, width: width.value, collapsed: collapsed.value })
      );
    } catch {
      /* Настройки действуют в текущем окне. */
    }
  });

  function openPanel(value: Tab) {
    tab.value = value;
    collapsed.value = false;
  }

  let x = 0;
  let start = 0;

  function startResize(event: PointerEvent) {
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    x = event.clientX;
    start = handle.parentElement?.offsetWidth ?? width.value;
  }

  function dragResize(event: PointerEvent) {
    if ((event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId))
      resize(start + x - event.clientX);
  }

  return { tabs, tab, collapsed, width, desktop, resize, openPanel, startResize, dragResize };
}

export interface Crumb {
  label: string;
  /** Без `to` — текущая страница (последняя крошка). */
  to?: string;
}

/**
 * Крошки текущей страницы (без главной). Вызывается из самой страницы, рядом с её данными:
 * ставит `<title>` и разметку schema.org `BreadcrumbList`, возвращает пункты для `<GeneralBreadcrumbs>`.
 */
export function useBreadcrumbs(items: MaybeRefOrGetter<Crumb[]>) {
  const crumbs = computed(() => toValue(items));
  const { siteUrl } = useRuntimeConfig().public;

  useHead({
    title: () =>
      crumbs.value
        .map(({ label }) => label)
        .reverse()
        .join(' | '),
    script: [
      {
        type: 'application/ld+json',
        innerHTML: () =>
          JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [{ label: 'Главная', to: '/' }, ...crumbs.value].map(
              ({ label, to }, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: label,
                ...(to && { item: siteUrl + to })
              })
            )
          })
      }
    ]
  });

  return crumbs;
}

interface PageSeo {
  title: string;
  description: string;
  path: string;
  image?: string;
  article?: boolean;
}

export function usePageSeo(page: PageSeo) {
  const { siteUrl } = useRuntimeConfig().public;
  const url = new URL(page.path, siteUrl).href;
  useHead({ link: [{ rel: 'canonical', href: url }] });
  useSeoMeta({
    title: page.title,
    description: page.description,
    ogType: page.article ? 'article' : 'website',
    ogUrl: url,
    ogTitle: page.title,
    ogDescription: page.description,
    ogImage: page.image,
    twitterCard: page.image ? 'summary_large_image' : 'summary',
    twitterTitle: page.title,
    twitterDescription: page.description,
    twitterImage: page.image
  });
  return url;
}

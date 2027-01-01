interface PageSeo {
  title: string;
  description: string;
  path: string;
  socialTitle?: string;
  socialDescription?: string;
  image?: string;
  article?: boolean;
}

export function usePageSeo(page: PageSeo) {
  const { siteUrl } = useRuntimeConfig().public;

  const url = () => new URL(page.path, siteUrl).href;

  useHead(() => ({ link: [{ rel: 'canonical', href: url() }] }));

  useSeoMeta({
    title: () => page.title,
    description: page.description,
    ogType: page.article ? 'article' : 'website',
    ogUrl: url,
    ogTitle: () => page.socialTitle ?? page.title,
    ogDescription: page.socialDescription ?? page.description,
    ogImage: page.image,
    twitterCard: page.image ? 'summary_large_image' : 'summary',
    twitterTitle: () => page.socialTitle ?? page.title,
    twitterDescription: page.socialDescription ?? page.description,
    twitterImage: page.image
  });

  return url();
}

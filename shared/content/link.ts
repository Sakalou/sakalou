export function isArticleLink(href: string) {
  if (href.length > 2048 || /[\s\\]/.test(href)) return false;
  return (
    /^\/(rides|blog)\/[a-z0-9-]+$/.test(href) ||
    (/^https?:\/\/[^/]/i.test(href) && URL.canParse(href))
  );
}

/** Ключ варианта из D1 не содержит имени бакета и начального слеша. */
export function mediaUrl(storageKey: string) {
  const { mediaUrl: base } = useRuntimeConfig().public;

  return `${base.replace(/\/$/, '')}/${storageKey.split('/').map(encodeURIComponent).join('/')}`;
}

/** Старые документы хранят имя файла в папке публикации на ImageKit. */
export function photoUrl(category: Category, slug: string, file: string, transform?: string) {
  const { imageKitUrl } = useRuntimeConfig().public;

  return `${imageKitUrl}/${category}/${slug}/${file}${transform ? `?tr=${transform}` : ''}`;
}

/** `srcset` из ширин: `w-720,f-webp,q-70 720w, …`. */
export function photoSrcset(
  category: Category,
  slug: string,
  file: string,
  widths: number[],
  height?: (width: number) => number
) {
  return widths
    .map((width) => {
      const size = `w-${width}${height ? `,h-${height(width)}` : ''}`;

      return `${photoUrl(category, slug, file, `${size},f-webp,q-70`)} ${width}w`;
    })
    .join(', ');
}

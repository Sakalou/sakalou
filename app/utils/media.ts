/** Адрес файла фото поста. Сейчас ImageKit; позже заменится на R2 (`mediaUrl` в runtimeConfig). */
export function photoUrl(category: Category, slug: string, file: string, transform?: string) {
  const { mediaUrl } = useRuntimeConfig().public;

  return `${mediaUrl}/${category}/${slug}/${file}${transform ? `?tr=${transform}` : ''}`;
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

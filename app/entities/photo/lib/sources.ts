import type { PublicPhoto } from '#shared/types/photo';

export function getPhotoVariant(photo: PublicPhoto, maxSide = 2048) {
  const variant =
    photo.variants.filter((v) => Math.max(v.width, v.height) <= maxSide).at(-1) ??
    photo.variants[0];
  if (!variant) throw Error('Нет вариантов ' + photo.id);
  return variant;
}

export function getPhotoSrc(photo: PublicPhoto, maxSide = 2048) {
  return mediaUrl(getPhotoVariant(photo, maxSide).storageKey);
}

export function getPhotoSrcset(photo: PublicPhoto) {
  return photo.variants
    .filter((v) => Math.max(v.width, v.height) <= 2048)
    .map((v) => mediaUrl(v.storageKey) + ' ' + v.width + 'w')
    .join(', ');
}

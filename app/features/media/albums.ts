import type { PublicPhoto } from '#shared/types/photo';

export interface Album {
  id: string;
  title: string;
  description: string | null;
  parentId: string | null;
  coverPhotoId: string | null;
  count: number;
  createdAt: string;
  cover?: PublicPhoto;
}

export function albumOptions(albums: Album[]) {
  const result: { id: string; label: string }[] = [];

  function visit(parent: string | null, prefix: string) {
    for (const a of albums)
      if (a.parentId === parent) {
        result.push({ id: a.id, label: prefix + a.title + ' (' + a.count + ')' });
        visit(a.id, prefix + a.title + ' / ');
      }
  }

  visit(null, '');
  return result;
}

export async function writeAlbum(body: Record<string, unknown>) {
  const result = await $fetch('/api/admin/albums', {
    method: 'POST',
    headers: { 'X-Editor': 'sakalou' },
    body,
    retry: 0
  });
  if (!result?.id) throw Error('Повторите вход в редакцию');
  return result.id;
}

export function mediaError(e: unknown) {
  return (
    (e as { data?: { message?: string } }).data?.message ||
    'Не удалось сохранить изменения. Проверьте соединение и вход в редакцию.'
  );
}

export function albumPath(id: string) {
  return id ? '/admin/media/' + encodeURIComponent(id) : '/admin/media';
}

export function albumTrail(albums: Album[], id: string) {
  const trail: Album[] = [];
  let current = albums.find((a) => a.id === id);

  while (current && !trail.includes(current)) {
    trail.unshift(current);
    const parent = current.parentId;
    current = albums.find((a) => a.id === parent);
  }

  return trail;
}

export async function albumPhotos(album: string, q = '', signal?: AbortSignal) {
  async function load(offset: number) {
    return $fetch('/api/admin/photos', { query: { album, q, offset, limit: 240 }, signal });
  }

  const result = await load(0);
  const photos = result.items;
  let more = result.more && photos.length > 0;
  while (more) {
    const next = await load(photos.length);
    photos.push(...next.items);
    more = next.more && next.items.length > 0;
  }
  return photos;
}

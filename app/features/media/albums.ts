export interface Album {
  id: string;
  title: string;
  description: string | null;
  parentId: string | null;
  coverPhotoId: string | null;
  count: number;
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

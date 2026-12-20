import type { R2Bucket, R2Object } from '@cloudflare/workers-types';
import type { H3Event } from 'h3';

function metadata(object: R2Object) {
  return {
    contentType: object.httpMetadata?.contentType ?? 'application/octet-stream',
    size: object.size,
    etag: object.httpEtag
  };
}

/** Публичные файлы с неизменяемыми ключами. Для замены нужен новый ключ. */
export function createStorage(bucket: R2Bucket) {
  return {
    /** false означает, что объект с этим ключом уже существует. */
    async put(key: string, data: ArrayBuffer | Uint8Array, contentType: string) {
      const object = await bucket.put(key, data, {
        onlyIf: { etagDoesNotMatch: '*' },
        httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' }
      });

      return object !== null;
    },

    async get(key: string) {
      const object = await bucket.get(key);
      return object ? { ...metadata(object), body: object.body } : null;
    },

    async head(key: string) {
      const object = await bucket.head(key);
      return object ? metadata(object) : null;
    },

    async *list(prefix: string) {
      let cursor: string | undefined;
      do {
        const page = await bucket.list({ prefix, cursor });
        for (const { key, size, uploaded } of page.objects) {
          yield { key, size, uploaded };
        }
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
    },

    delete(key: string) {
      return bucket.delete(key);
    }
  };
}

export type Storage = ReturnType<typeof createStorage>;

export function getStorage(event: H3Event): Storage {
  const bucket = (event.context.cloudflare?.env as { MEDIA?: R2Bucket } | undefined)?.MEDIA;
  if (!bucket) throw createError({ statusCode: 500, message: 'Хранилище недоступно' });

  return createStorage(bucket);
}

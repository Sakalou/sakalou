import { type AnyD1Database, drizzle } from 'drizzle-orm/d1';
import type { H3Event } from 'h3';
import * as schema from '../db/schema';

export { schema };

/** Drizzle поверх D1-привязки `DB` из wrangler.jsonc. */
export function useDb(event: H3Event) {
  const db = (event.context.cloudflare?.env as { DB?: AnyD1Database } | undefined)?.DB;

  if (!db) throw createError({ statusCode: 500, statusMessage: 'D1-привязка DB недоступна' });

  return drizzle(db, { schema });
}

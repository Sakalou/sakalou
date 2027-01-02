import { z } from 'zod';
import { listMedia } from '../../db/queries/media';

const filter = z.object({
  page: z.coerce.number().int().min(1).max(400000).optional(),
  destination: z.string().min(1).max(150).optional(),
  album: z.string().max(150).optional(),
  view: z.enum(['all', 'unused', 'trash']).optional(),
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(240).optional(),
  offset: z.coerce.number().int().min(0).max(10000000).default(0)
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return listMedia(getDb(event), await getValidatedQuery(event, filter.parse));
});

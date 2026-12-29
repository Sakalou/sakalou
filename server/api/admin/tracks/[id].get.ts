import { z } from 'zod';
import { getTrackStorage } from '../../../storage/tracks';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = z.uuid().safeParse(getRouterParam(event, 'id'));
  if (!id.success) throw createError({ statusCode: 400 });
  const object = await getTrackStorage(event).getGpx(id.data);
  if (!object) throw createError({ statusCode: 404 });
  setResponseHeaders(event, {
    'Content-Type': 'application/gpx+xml',
    'Content-Disposition': 'attachment; filename="' + id.data + '.gpx"',
    'X-Content-Type-Options': 'nosniff'
  });
  return object.body;
});

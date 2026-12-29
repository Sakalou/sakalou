import { z } from 'zod';

import { maxTracks } from '../../../../shared/admin/tracks';
import { getTrackStorage } from '../../../storage/tracks';
import { rideGeometry } from '../../../services/ride';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const ids = z
    .array(z.uuid())
    .min(1)
    .max(maxTracks)
    .safeParse(await readBody(event));
  if (!ids.success) throw createError({ statusCode: 422 });
  return rideGeometry(getTrackStorage(event), ids.data);
});

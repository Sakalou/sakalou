export interface PhotoAlt {
  id: string;
  alt: string;
  revision: number;
}

function openChannel() {
  try {
    return new BroadcastChannel('sakalou:admin:photo-alt');
  } catch {
    // Браузер может запретить обмен между вкладками.
    return undefined;
  }
}

export function broadcastPhotoAlt({ id, alt, revision }: PhotoAlt) {
  const channel = openChannel();
  if (!channel) return;
  try {
    channel.postMessage({ id, alt, revision });
  } finally {
    channel.close();
  }
}

export function listenPhotoAlt(receive: (update: PhotoAlt) => void) {
  const channel = openChannel();
  if (!channel) return;

  channel.onmessage = ({ data }) => {
    if (
      typeof data?.id === 'string' &&
      typeof data.alt === 'string' &&
      data.alt.length <= 500 &&
      Number.isSafeInteger(data.revision)
    )
      receive(data);
  };

  return () => channel.close();
}

export function applyPhotoAlt(photo: PhotoAlt, update: PhotoAlt) {
  if (photo.id !== update.id || photo.revision >= update.revision) return;
  photo.alt = update.alt;
  photo.revision = update.revision;
}

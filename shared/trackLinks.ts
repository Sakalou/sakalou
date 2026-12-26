export interface TrackLink {
  label: string;
  url: string;
}

export function linkLabel(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const services: Record<string, string> = {
      'connect.garmin.com': 'Garmin Connect',
      'mapmagic.app': 'MapMagic',
      'strava.com': 'Strava'
    };
    return Object.hasOwn(services, host) ? services[host] : host;
  } catch {
    return '';
  }
}

export function isTrackUrl(url: string) {
  return /^https?:\/\//i.test(url) && !!linkLabel(url);
}

export const youtubeId = /^[a-zA-Z0-9_-]{11}$/;

export function parseYoutubeLink(input: string) {
  const value = input.trim();
  const url = URL.parse(/^https?:\/\//i.test(value) ? value : 'https://' + value);
  if (!url || url.username || url.password || url.port) return;

  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname.replace(/\/$/, '');
  let id: string | null | undefined;
  if (host === 'youtu.be') {
    id = path.slice(1);
  } else if (host === 'youtube-nocookie.com') {
    id = /^\/embed\/([^/]+)$/.exec(path)?.[1];
  } else if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
    id =
      path === '/watch'
        ? url.searchParams.get('v')
        : /^\/(?:shorts|embed|live)\/([^/]+)$/.exec(path)?.[1];
  }
  if (id && youtubeId.test(id)) return { id, horizontal: !path.startsWith('/shorts/') };
}

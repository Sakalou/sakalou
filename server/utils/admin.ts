import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { H3Event } from 'h3';

// Публичные параметры приложения Sakalou Editor. Список разрешённых адресов хранит Access.
const issuer = 'https://old-poetry-fe65.cloudflareaccess.com';
const audience = 'd8e2244e44aeac9648b436b53e8f18e32dcba4133541a5646f555e0c2f25fe8b';
const keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));

export async function requireAdmin(event: H3Event) {
  setResponseHeaders(event, {
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Frame-Options': 'DENY'
  });
  const url = getRequestURL(event);
  const denied = () =>
    createError({ statusCode: 403, message: 'Вход через Cloudflare Access обязателен' });
  if (
    !['GET', 'HEAD'].includes(event.method) &&
    (getHeader(event, 'origin') !== url.origin || getHeader(event, 'x-editor') !== 'sakalou')
  )
    throw denied();
  if (import.meta.dev && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return;
  const token = getHeader(event, 'cf-access-jwt-assertion');
  if (url.hostname !== 'sakalou.by' || !token) throw denied();
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'email', 'sub']
    });
    if (payload.type !== 'app' || !payload.email) throw denied();
  } catch {
    throw denied();
  }
}

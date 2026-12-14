/** Не позволяем тексту из публикации завершить тег script. */
export function serializeJsonLd(value: object) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

const messages: Record<number, string> = {
  400: 'Некорректный запрос',
  401: 'Необходимо войти',
  403: 'Доступ запрещён',
  404: 'Страница не найдена',
  410: 'Страница удалена',
  429: 'Слишком много запросов',
  500: 'Не удалось загрузить страницу',
  502: 'Ошибка ответа сервера',
  503: 'Сайт временно недоступен',
  504: 'Сервер не успел ответить'
};

export function pageErrorTitle(statusCode: number) {
  return messages[statusCode] ?? 'Не удалось открыть страницу';
}

export function throwPageError(error: { statusCode?: number }): never {
  const statusCode = error.statusCode || 500;
  throw createError({ statusCode, message: pageErrorTitle(statusCode), fatal: true });
}

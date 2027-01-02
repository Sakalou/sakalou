export const PUBLIC_PAGE_SIZE = 12;
export const ADMIN_PAGE_SIZE = 24;
export const MEDIA_PAGE_SIZE = 48;

export function parsePage(value: unknown) {
  if (value === undefined) return 1;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;

  const page = Number(value);
  return Number.isSafeInteger(page * Math.max(PUBLIC_PAGE_SIZE, ADMIN_PAGE_SIZE, MEDIA_PAGE_SIZE))
    ? page
    : null;
}

export function pagination(page: number, pageSize: number, total: number) {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export function pageNumbers(page: number, total: number) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, null, total];
  if (page >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];

  return [1, null, page - 1, page, page + 1, null, total];
}

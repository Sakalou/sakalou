export const CATEGORIES = ['rides', 'blog'] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_NAMES: Record<Category, string> = {
  rides: 'Велоотчеты',
  blog: 'Блог'
};

export function isCategory(value: unknown): value is Category {
  return CATEGORIES.some((category) => category === value);
}

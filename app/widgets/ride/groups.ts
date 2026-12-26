// Радиус в пикселях карты. Первый снимок задаёт положение маркера,
// порядок в группе совпадает с порядком снимков в отчёте.
export function groupPhotos(points: { x: number; y: number }[], radius = 32) {
  const groups: number[][] = [];
  const cells = new Map<string, number[][]>();
  points.forEach(({ x, y }, i) => {
    const col = Math.floor(x / radius),
      row = Math.floor(y / radius);
    for (let a = col - 1; a <= col + 1; a++) {
      for (let b = row - 1; b <= row + 1; b++) {
        for (const group of cells.get(a + ',' + b) ?? []) {
          const anchor = points[group[0]!]!;
          if (Math.hypot(anchor.x - x, anchor.y - y) <= radius) {
            group.push(i);
            return;
          }
        }
      }
    }
    const key = col + ',' + row;
    const group = [i];
    cells.set(key, [...(cells.get(key) ?? []), group]);
    groups.push(group);
  });
  return groups;
}

interface Tile { x: number; y: number; width: number; height: number }

/** Fractional coordinates in input order. Split the longer screen dimension
 * at the weight boundary nearest half, placing larger groups first. */
export function treemap(weights: readonly number[], aspect: number): Tile[] {
  const tiles = weights.map(() => ({ x: 0, y: 0, width: 0, height: 0 }));
  const items = weights.map((weight, index) => ({ weight, index }))
    .filter(item => item.weight > 0 && Number.isFinite(item.weight))
    .sort((a, b) => b.weight - a.weight);

  function split(rows: typeof items, x: number, y: number, right: number, bottom: number) {
    const width = right - x, height = bottom - y;
    if (rows.length === 1) {
      tiles[rows[0].index] = { x, y, width, height };
      return;
    }
    const total = rows.reduce((sum, item) => sum + item.weight, 0);
    let cut = 1, left = rows[0].weight;
    while (cut < rows.length - 1) {
      const next = left + rows[cut].weight;
      if (Math.abs(next - total / 2) >= Math.abs(left - total / 2)) break;
      left = next;
      cut++;
    }
    const fraction = left / total;
    if (width * aspect >= height) {
      const mid = x + width * fraction;
      split(rows.slice(0, cut), x, y, mid, bottom);
      split(rows.slice(cut), mid, y, right, bottom);
    } else {
      const mid = y + height * fraction;
      split(rows.slice(0, cut), x, y, right, mid);
      split(rows.slice(cut), x, mid, right, bottom);
    }
  }

  if (items.length) split(items, 0, 0, 1, 1);
  return tiles;
}

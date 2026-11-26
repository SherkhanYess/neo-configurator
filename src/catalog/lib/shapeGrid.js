// Раскладка огранок на странице модели: не больше MAX в ряд, а ряды —
// поровну, чтобы сетка была симметричной при любом числе огранок: 10 — две
// строки по 5, 8 (RISE) — две по 4, 6 — две по 3. Если поровну не делится
// (7 → 4 + 3), неполный ряд стоит по центру (см. .mp-shapes в index.css).
// Размер плитки от числа колонок не зависит — тот же, что при пяти в ряд
// (решение владельца, 26.11.2026); сетка стоит по центру.
export const SHAPES_PER_ROW_MAX = 5;

export function shapeColumns(count, max = SHAPES_PER_ROW_MAX) {
  if (!(count > 0)) return 1;
  const rows = Math.ceil(count / max);
  return Math.ceil(count / rows);
}

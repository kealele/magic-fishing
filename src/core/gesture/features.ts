import { boundingBox, distance, pathLength, resample } from './geometry';
import type { Point } from './types';

/** «Жёсткие» признаки штриха — проверки да/нет поверх оценки похожести (см. CLAUDE.md, п. 2.3). */
export interface StrokeFeatures {
  /** Длина пути в пикселях. */
  pathLength: number;
  /** |старт − конец| / диагональ бокса. ~0 — замкнутая фигура, ~1 — открытая. */
  gap: number;
  /** Ширина / высота бокса. */
  aspect: number;
  /** Число углов (резких поворотов) при обходе как открытой линии. */
  cornersOpen: number;
  /** Число углов при обходе как замкнутого контура (стык конца и начала тоже проверяется). */
  cornersClosed: number;
}

export interface CornerOptions {
  /** Сколько точек ресэмплинга. */
  n: number;
  /** Окно сравнения направлений в точках. */
  window: number;
  /** Порог поворота в градусах, выше которого точка считается углом. */
  angleDeg: number;
}

export const DEFAULT_CORNER_OPTIONS: CornerOptions = { n: 64, window: 4, angleDeg: 50 };

function turnAngle(a: Point, b: Point, c: Point): number {
  const v1x = b.x - a.x, v1y = b.y - a.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
  if (l1 === 0 || l2 === 0) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Подсчёт углов: на равномерно ресэмплированном пути сравниваем направление «до» и «после»
 * точки на окне `window`; углы — локальные максимумы поворота выше порога.
 * Окно сглаживает дрожание руки.
 */
export function countCorners(points: readonly Point[], cyclic: boolean, opts: CornerOptions = DEFAULT_CORNER_OPTIONS): number {
  const n = opts.n;
  const w = opts.window;
  let r = resample(points, n);
  if (cyclic) r = r.slice(0, n - 1); // последняя ≈ первой
  const m = r.length;
  const at = (i: number): Point => r[((i % m) + m) % m]!;
  const angles: number[] = new Array<number>(m).fill(0);
  const from = cyclic ? 0 : w;
  const to = cyclic ? m : m - w;
  for (let i = from; i < to; i++) angles[i] = turnAngle(at(i - w), at(i), at(i + w));
  // Угол = локальный максимум поворота выше порога. При равенстве побеждает более ранняя точка,
  // поэтому один плавный угол не считается дважды.
  let corners = 0;
  for (let i = from; i < to; i++) {
    const a = angles[i]!;
    if (a < opts.angleDeg) continue;
    let isMax = true;
    for (let k = -w; k <= w && isMax; k++) {
      if (k === 0) continue;
      const j = cyclic ? (((i + k) % m) + m) % m : i + k;
      if (j < 0 || j >= m) continue;
      const b = angles[j]!;
      if (b > a || (b === a && k < 0)) isMax = false;
    }
    if (isMax) corners++;
  }
  return corners;
}

export function extractFeatures(points: readonly Point[], cornerOpts: CornerOptions = DEFAULT_CORNER_OPTIONS): StrokeFeatures {
  const box = boundingBox(points);
  const diag = Math.hypot(box.width, box.height) || 1;
  const first = points[0] ?? { x: 0, y: 0 };
  const last = points[points.length - 1] ?? first;
  return {
    pathLength: pathLength(points),
    gap: distance(first, last) / diag,
    aspect: box.height === 0 ? Infinity : box.width / box.height,
    cornersOpen: countCorners(points, false, cornerOpts),
    cornersClosed: countCorners(points, true, cornerOpts),
  };
}


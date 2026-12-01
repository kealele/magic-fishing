import { resample } from './geometry';
import type { Point } from './types';
import type { Rng } from '../util/rng';

/**
 * Генератор «человеческих» кривых штрихов из идеальной формы — для калибровки порогов
 * и регрессионных тестов распознавания. Моделирует: размер, перекос пропорций, наклон,
 * плавное «плавание» руки, скругление углов, дрожание, недорисовку/перехлёст у замкнутых,
 * неравномерную частоту точек (FPS/скорость), обратное направление и произвольный старт.
 */
export interface SloppyOptions {
  /** Наклон ±градусов. */
  rotationDeg: number;
  /** Плавное отклонение, доля от размера фигуры. */
  wobble: number;
  /** Дрожание, пиксели. */
  jitterPx: number;
  /** Перекос пропорций ±доля. */
  aspectJitter: number;
  /** Скругление углов: окно сглаживания (в точках из 100). */
  maxSmoothing: number;
  /** Недорисовка/перехлёст замкнутых фигур, доля длины. */
  closureError: number;
  /** Рисовать в обратном направлении с вероятностью. */
  reverseChance: number;
}

export const SLOPPY_LEVELS = {
  neat: { rotationDeg: 8, wobble: 0.02, jitterPx: 0.8, aspectJitter: 0.08, maxSmoothing: 2, closureError: 0.03, reverseChance: 0.3 },
  normal: { rotationDeg: 15, wobble: 0.045, jitterPx: 1.5, aspectJitter: 0.15, maxSmoothing: 4, closureError: 0.06, reverseChance: 0.3 },
  sloppy: { rotationDeg: 20, wobble: 0.07, jitterPx: 2.5, aspectJitter: 0.22, maxSmoothing: 6, closureError: 0.1, reverseChance: 0.3 },
} as const satisfies Record<string, SloppyOptions>;

export function sloppyStroke(ideal: readonly Point[], closed: boolean, rng: Rng, o: SloppyOptions): Point[] {
  const n = 100;
  let pts = resample(ideal, n);
  if (closed) {
    const loop = pts.slice(0, n - 1);
    const start = Math.floor(rng() * loop.length);
    pts = [...loop.slice(start), ...loop.slice(0, start)];
    pts.push({ ...pts[0]! });
  }
  if (rng() < o.reverseChance) pts.reverse();

  // нормируем к ~1
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  pts = pts.map((p) => ({ x: (p.x - cx) / size, y: (p.y - cy) / size }));

  // скругление углов
  const win = Math.floor(rng() * (o.maxSmoothing + 1));
  if (win > 0) {
    pts = pts.map((_, i) => {
      let sx = 0, sy = 0, c = 0;
      for (let k = -win; k <= win; k++) {
        const j = closed ? (((i + k) % (n - 1)) + (n - 1)) % (n - 1) : Math.max(0, Math.min(n - 1, i + k));
        sx += pts[j]!.x; sy += pts[j]!.y; c++;
      }
      return { x: sx / c, y: sy / c };
    });
  }

  // плавное «плавание» руки: сумма синусоид вдоль пути
  const waves = Array.from({ length: 3 }, () => ({
    fx: 0.5 + rng() * 2.5, px: rng() * Math.PI * 2, ax: (rng() * 2 - 1) * o.wobble,
    fy: 0.5 + rng() * 2.5, py: rng() * Math.PI * 2, ay: (rng() * 2 - 1) * o.wobble,
  }));
  pts = pts.map((p, i) => {
    const t = i / (n - 1);
    let dx = 0, dy = 0;
    for (const w of waves) {
      dx += w.ax * Math.sin(2 * Math.PI * w.fx * t + w.px);
      dy += w.ay * Math.sin(2 * Math.PI * w.fy * t + w.py);
    }
    return { x: p.x + dx, y: p.y + dy };
  });

  // недорисовка / перехлёст замкнутой фигуры
  if (closed && o.closureError > 0) {
    const e = (rng() * 2 - 1) * o.closureError;
    const k = Math.round(Math.abs(e) * n);
    if (e < 0) pts = pts.slice(0, n - k);
    else pts = [...pts, ...pts.slice(1, 1 + k)];
  }

  // перекос, наклон, размер, позиция
  const ax = 1 + (rng() * 2 - 1) * o.aspectJitter;
  const ay = 1 + (rng() * 2 - 1) * o.aspectJitter;
  const rot = ((rng() * 2 - 1) * o.rotationDeg * Math.PI) / 180;
  const scale = 90 + rng() * 260;
  const ox = 200 + rng() * 600, oy = 200 + rng() * 300;
  const c = Math.cos(rot), s = Math.sin(rot);
  pts = pts.map((p) => {
    const x = p.x * ax, y = p.y * ay;
    return { x: (x * c - y * s) * scale + ox, y: (x * s + y * c) * scale + oy };
  });

  // неравномерная выборка: «пропуски кадров» — выкидываем случайные точки
  pts = pts.filter((_, i) => i === 0 || i === pts.length - 1 || rng() > 0.35);

  // дрожание
  return pts.map((p) => ({ x: p.x + (rng() * 2 - 1) * o.jitterPx, y: p.y + (rng() * 2 - 1) * o.jitterPx }));
}

/** Фигуры, которые НЕ являются сигилами — для замера ложных срабатываний. */
export const DISTRACTORS: Record<string, { path: Point[]; closed: boolean }> = {
  line: { path: [{ x: 0, y: 0 }, { x: 1, y: 0.1 }], closed: false },
  square: { path: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }], closed: true },
  s_curve: {
    path: Array.from({ length: 60 }, (_, i) => {
      const t = (i / 59) * Math.PI * 2;
      return { x: Math.sin(t) * 0.5, y: i / 59 };
    }),
    closed: false,
  },
  eight: {
    path: Array.from({ length: 80 }, (_, i) => {
      const t = (i / 79) * Math.PI * 2;
      return { x: Math.sin(2 * t) * 0.3, y: -Math.cos(t) * 0.5 };
    }),
    closed: true,
  },
  letter_m: { path: [{ x: 0, y: 1 }, { x: 0.15, y: 0 }, { x: 0.5, y: 0.6 }, { x: 0.85, y: 0 }, { x: 1, y: 1 }], closed: false },
  arc_u: {
    path: Array.from({ length: 40 }, (_, i) => {
      const t = (i / 39) * Math.PI;
      return { x: -Math.cos(t), y: Math.sin(t) };
    }),
    closed: false,
  },
};

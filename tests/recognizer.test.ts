import { describe, expect, it } from 'vitest';
import { CAST_SIGILS, FIGHT_SIGILS } from '../src/core/content/sigils';
import { countCorners } from '../src/core/gesture/features';
import { resample } from '../src/core/gesture/geometry';
import { SigilRecognizer } from '../src/core/gesture/recognizer';
import type { Point } from '../src/core/gesture/types';

const place = (pts: Point[], s = 200, ox = 300, oy = 300): Point[] => pts.map((p) => ({ x: p.x * s + ox, y: p.y * s + oy }));
const rotateDeg = (pts: Point[], deg: number): Point[] => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c }));
};

describe('Распознаватель', () => {
  const rec = new SigilRecognizer(FIGHT_SIGILS);

  it.each(FIGHT_SIGILS.map((s) => [s.id, s] as const))('идеальный %s распознаётся', (_, s) => {
    const r = rec.recognize(place(s.path));
    expect(r.outcome).toBe('match');
    expect(r.id).toBe(s.id);
  });

  it('не зависит от направления обхода и точки старта замкнутой фигуры', () => {
    const star = FIGHT_SIGILS.find((s) => s.id === 'star')!;
    const pts = resample(star.path, 100).slice(0, 99);
    const shifted = [...pts.slice(37), ...pts.slice(0, 37)];
    shifted.push({ ...shifted[0]! });
    expect(rec.recognize(place(shifted)).id).toBe('star');
    expect(rec.recognize(place([...shifted].reverse())).id).toBe('star');
  });

  it('наклон в пределах допуска прощается, сильный — нет', () => {
    const fire = FIGHT_SIGILS.find((s) => s.id === 'fire')!;
    expect(rec.recognize(place(rotateDeg(fire.path, 15))).id).toBe('fire');
    // перевёрнутый треугольник — это уже не Пламя
    const r = rec.recognize(place(rotateDeg(fire.path, 180)));
    expect(r.outcome === 'match' && r.id === 'fire').toBe(false);
  });

  it('слишком короткий штрих (клик) отклоняется', () => {
    const r = rec.recognize([{ x: 0, y: 0 }, { x: 3, y: 4 }]);
    expect(r.outcome).toBe('reject');
  });

  it('«защёлкнутый» шаблон лежит там же, где рисовали', () => {
    const fire = FIGHT_SIGILS.find((s) => s.id === 'fire')!;
    const r = rec.recognize(place(fire.path, 150, 500, 400));
    const best = r.candidates[0]!;
    const cx = best.snapped.reduce((a, p) => a + p.x, 0) / best.snapped.length;
    expect(Math.abs(cx - (500 + 0.5 * 150))).toBeLessThan(25);
  });

  it('прямая линия не считается галочкой', () => {
    const cast = new SigilRecognizer(CAST_SIGILS);
    const r = cast.recognize(place([{ x: 0, y: 0 }, { x: 1, y: 0.05 }]));
    expect(r.outcome === 'match' && r.id === 'cast_check').toBe(false);
  });
});

describe('Углы', () => {
  it('у идеальных многоугольников считаются верно', () => {
    for (const s of [...FIGHT_SIGILS, ...CAST_SIGILS]) {
      if (s.corners === undefined) continue;
      expect(countCorners(s.path, s.closed), s.id).toBe(s.corners);
    }
  });
});

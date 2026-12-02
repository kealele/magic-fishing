import type { SigilShape } from '../gesture/recognizer';
import { circle, heart, pentagram, polyline, spiral } from '../gesture/shapes';

/**
 * Сигилы. Формы подобраны так, чтобы внутри одного набора они не путались:
 * разное число углов, замкнутость и общий силуэт. Наборы заброса и вываживания
 * распознаются раздельно, поэтому между наборами пересечения допустимы.
 * Проверка: `npm run calibrate` (матрица путаницы на синтетических кривых штрихах).
 */
export interface SigilDef extends SigilShape {
  name: string;
  /** Подсказка, как рисовать. */
  hint: string;
}

/** Шкала скорости заброса: быстрее fastMs — максимум, медленнее slowMs — 0, между — линейно. */
export interface SpeedScale {
  fastMs: number;
  slowMs: number;
}

/**
 * Фигура заброса: у каждой своя шкала скорости — фигуры рисуются с разной скоростью
 * (решение автора 2026-12-02). Подбор по живому логу автора (148 штрихов):
 * Подбор по трём логам автора (335 удачных штрихов, решение 2026-12-02):
 * fastMs ≈ быстрые 10% штрихов, slowMs ≈ медленные 10% (средний заброс получает ~70–75% скорости).
 * История: × 7 от быстрых 25% (время почти не влияло) → × 2.5 → быстрые/медленные 10% → быстрые 10% / медленные 25%
 * (слишком жёстко, автор вернул быстрые/медленные 10%).
 * Медианы штриха по всем логам: Галочка 0.38 с, Зигзаг 0.68 с, Круг 0.71 с (от лога к логу автор рисует быстрее).
 */
export interface CastSigilDef extends SigilDef {
  speed: SpeedScale;
}

/** Фигуры заброса — простые. */
export const CAST_SIGILS: CastSigilDef[] = [
  { id: 'cast_circle', name: 'Круг', hint: 'Замкнутый круг, начать где угодно', path: circle(), closed: true, speed: { fastMs: 530, slowMs: 1250 } },
  { id: 'cast_check', name: 'Галочка', hint: 'Короткий штрих вниз, длинный вверх', path: polyline([[0, 0.55], [0.35, 1], [1, 0]]), closed: false, corners: 1, speed: { fastMs: 250, slowMs: 750 } },
  { id: 'cast_z', name: 'Зигзаг', hint: 'Буква Z', path: polyline([[0, 0], [1, 0], [0, 1], [1, 1]]), closed: false, corners: 2, speed: { fastMs: 500, slowMs: 1300 } },
];

/** Боевые сигилы вываживания: 3 уровня сложности по 2. */
export const FIGHT_SIGILS: SigilDef[] = [
  { id: 'fire', name: 'Пламя', hint: 'Треугольник остриём вверх', path: polyline([[0.5, 0], [1, 0.87], [0, 0.87]], true), closed: true, corners: 3 },
  { id: 'lightning', name: 'Молния', hint: 'Зигзаг сверху вниз', path: polyline([[0.62, 0], [0.18, 0.55], [0.78, 0.45], [0.36, 1]]), closed: false, corners: 2 },
  { id: 'ice', name: 'Лёд', hint: 'Песочные часы: верх, диагональ, низ, диагональ', path: polyline([[0.1, 0], [0.9, 0], [0.1, 1], [0.9, 1]], true), closed: true, corners: 4 },
  { id: 'charm', name: 'Чары', hint: 'Сердце', path: heart(), closed: true },
  { id: 'whirlpool', name: 'Водоворот', hint: 'Спираль из центра, 2 витка', path: spiral(), closed: false, allowMirror: true },
  { id: 'star', name: 'Звезда', hint: 'Пятиконечная звезда одним росчерком', path: pentagram(), closed: true, corners: 5 },
];

export const ALL_SIGILS: SigilDef[] = [...CAST_SIGILS, ...FIGHT_SIGILS];
export const sigilById = (id: string): SigilDef | undefined => ALL_SIGILS.find((s) => s.id === id);

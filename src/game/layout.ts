import type { Rect } from '@core/gesture/types';

/**
 * Раскладка экрана: интерфейс по краям, большая зона рисования по центру
 * (решение автора: поверх интерфейса не рисуют, целиться не нужно).
 * Ландшафт — книга заклинаний справа, портрет (телефон) — снизу.
 */
export interface Layout {
  width: number;
  height: number;
  portrait: boolean;
  /** Верхняя полоса HUD. */
  hud: Rect;
  /** Панель книги заклинаний / подсказки заброса. */
  side: Rect;
  /** Зона рисования. */
  draw: Rect;
  /** Уровень воды (y) внутри зоны рисования. */
  waterY: number;
}

export function computeLayout(width: number, height: number): Layout {
  const portrait = height > width * 1.1;
  const m = Math.round(Math.max(8, Math.min(width, height) * 0.015));
  const hudH = portrait ? 92 : 76;
  const hud = { x: m, y: m, width: width - 2 * m, height: hudH };
  let side: Rect;
  let draw: Rect;
  if (portrait) {
    const sideH = Math.round(Math.min(190, Math.max(130, height * 0.2)));
    side = { x: m, y: height - m - sideH, width: width - 2 * m, height: sideH };
    draw = { x: m, y: hud.y + hudH + m, width: width - 2 * m, height: side.y - (hud.y + hudH) - 2 * m };
  } else {
    const sideW = Math.round(Math.min(300, Math.max(210, width * 0.2)));
    side = { x: width - m - sideW, y: hud.y + hudH + m, width: sideW, height: height - hudH - 3 * m };
    draw = { x: m, y: side.y, width: side.x - 2 * m, height: side.height };
  }
  return { width, height, portrait, hud, side, draw, waterY: draw.y + draw.height * 0.16 };
}

export const contains = (r: Rect, x: number, y: number): boolean => x >= r.x && y >= r.y && x <= r.x + r.width && y <= r.y + r.height;

import type * as Phaser from 'phaser';
import { ALL_SIGILS } from '@core/content/sigils';
import { SLOPPY_LEVELS, sloppyStroke } from '@core/gesture/synthetic';
import { mulberry32 } from '@core/util/rng';
import type { Rect } from '@core/gesture/types';
import type { Services } from '../services';

/**
 * Только для dev-сборки: «рисует» сигил синтетическими pointer-событиями по canvas —
 * для ручных и автоматических (Playwright) проверок полного цикла заброс → вываживание.
 * window.__drawSigil('fire', 'normal') → результат распознавания из лога.
 * На забросе штрих кладётся на показанный контур; place сдвигает (доли размера фигуры) и масштабирует его.
 */
export function installTestDriver(game: Phaser.Game, services: Services): void {
  let seed = 1000;
  const drawSigil = (sigilId: string, level: keyof typeof SLOPPY_LEVELS = 'normal', box = 0.45, place: { dx?: number; dy?: number; scale?: number } = {}) => {
    const s = ALL_SIGILS.find((x) => x.id === sigilId);
    if (!s) throw new Error(`Нет сигила ${sigilId}`);
    const key = game.scene.isActive('Fight') ? 'Fight' : 'Cast';
    const scene = game.scene.getScene(key) as unknown as { layout: { draw: Rect }; ghostRect?: Rect };
    // Заброс: обводим показанный контур (фигура занимает 76% его квадрата), вываживание — центр зоны.
    const d = key === 'Cast' && scene.ghostRect ? scene.ghostRect : scene.layout.draw;
    if (key === 'Cast') box = 0.76;
    const raw = sloppyStroke(s.path, s.closed, mulberry32(seed++), SLOPPY_LEVELS[level]);
    const xs = raw.map((p) => p.x), ys = raw.map((p) => p.y);
    const figure = Math.min(d.width, d.height) * box;
    const k = (figure * (place.scale ?? 1)) / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2;
    const canvas = game.canvas;
    const r = canvas.getBoundingClientRect();
    const sx = r.width / game.scale.width, sy = r.height / game.scale.height;
    const pts = raw.map((p) => ({ x: r.left + (d.x + d.width / 2 + (place.dx ?? 0) * figure + (p.x - mx) * k) * sx, y: r.top + (d.y + d.height / 2 + (place.dy ?? 0) * figure + (p.y - my) * k) * sy }));
    const ev = (type: string, p: { x: number; y: number }) =>
      canvas.dispatchEvent(new PointerEvent(type, { clientX: p.x, clientY: p.y, pointerId: 77, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerType: 'pen', bubbles: true }));
    ev('pointerdown', pts[0]!);
    for (const p of pts.slice(1)) ev('pointermove', p);
    ev('pointerup', pts[pts.length - 1]!);
    const l = services.log.all().at(-1);
    return l && { outcome: l.outcome, recognized: l.recognized, score: l.score, margin: l.margin, reason: l.reason, cast: l.cast };
  };
  Object.assign(window, { __game: game, __services: services, __drawSigil: drawSigil });
}

import type * as Phaser from 'phaser';
import { services } from './services';

/**
 * Переходы между хабом и вылазкой (docs/hub.md) — в одном месте, чтобы сцены не знали друг о друге лишнего.
 *
 * Хаб → Пристань «Рыбачить» → startTrip → Заброс → Вываживание → Улов → (Сумка) → continueTrip → Заброс …
 * Время вышло или «В хаб» → endTrip → Итоги вылазки → returnToHub → Хаб.
 */

/** Сцены вылазки, которые могут висеть поверх друг друга. */
const TRIP_SCENES = ['Cast', 'Fight', 'Result', 'Inventory', 'TripHud'] as const;
/** Сцены хаба. */
const HUB_SCENES = ['Hub', 'Building', 'Inventory'] as const;

function stopOthers(from: Phaser.Scene, keys: readonly string[]): void {
  for (const k of keys) if (k !== from.scene.key && from.scene.isActive(k)) from.scene.stop(k);
}

/** Выйти из хаба на рыбалку в локацию. */
export function startTrip(from: Phaser.Scene, locationId: string): void {
  services.startTrip(locationId);
  stopOthers(from, HUB_SCENES);
  from.scene.launch('Background');
  from.scene.launch('TripHud');
  from.scene.start('Cast');
}

/** Рыба разобрана (отпущена / в сумке / сорвалась): следующий заброс — или итоги, если время вышло. */
export function continueTrip(from: Phaser.Scene): void {
  if (services.trip?.timeUp) endTrip(from, 'timeout');
  else from.scene.start('Cast');
}

/** Новый заброс начать уже нельзя — кнопки «Дальше» ведут к итогам. */
export const tripTimeUp = (): boolean => services.trip?.timeUp ?? false;

/** Закончить вылазку и показать итоги (фон рыбалки остаётся под окном). */
export function endTrip(from: Phaser.Scene, reason: 'timeout' | 'manual'): void {
  services.trip?.end(reason);
  stopOthers(from, TRIP_SCENES);
  from.scene.start('TripSummary');
}

/** Из итогов — в хаб. */
export function returnToHub(from: Phaser.Scene): void {
  services.trip = null;
  stopOthers(from, [...TRIP_SCENES, 'Background']);
  from.scene.start('Hub');
}

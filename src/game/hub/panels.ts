import type * as Phaser from 'phaser';
import type { BuildingId } from '@core/content/buildings';
import type { Rect } from '@core/gesture/types';
import { boardPanel } from './panels/board';
import { pierPanel } from './panels/pier';
import { shopPanel } from './panels/shop';
import { towerPanel } from './panels/tower';

/** Что получает вкладка здания, чтобы нарисовать содержимое. */
export interface PanelContext {
  scene: Phaser.Scene;
  /** Область содержимого окна (экранные координаты). */
  area: Rect;
  /** Та же область, вычисленная заново, — для сцен-вставок, которые сами перестраиваются при ресайзе. */
  areaNow: () => Rect;
  /** Добавить объект: он удалится при перерисовке вкладки и закрытии окна. */
  add<T extends Phaser.GameObjects.GameObject>(o: T): T;
  /** Перерисовать вкладку (например, после покупки). */
  refresh(): void;
}

export interface BuildingTab {
  label: string;
  /** Нарисовать содержимое. Вызывается при открытии вкладки и при ресайзе (объекты прошлого вызова уже удалены). */
  render(ctx: PanelContext): void;
  /** Вкладку закрыли: переключили на другую или закрыли окно. */
  close?(scene: Phaser.Scene): void;
}

/**
 * Содержимое окна здания. Одна вкладка — без полосы вкладок.
 * Каждое здание — в своём файле `panels/<id>.ts`: механики зданий прорабатываются отдельно и не пересекаются.
 */
export interface BuildingPanel {
  tabs: readonly BuildingTab[];
}

export const BUILDING_PANELS: Record<BuildingId, BuildingPanel> = {
  tower: towerPanel,
  shop: shopPanel,
  board: boardPanel,
  pier: pierPanel,
};

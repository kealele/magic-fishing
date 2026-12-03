/**
 * Здания хаба (docs/hub.md). Решение автора 2026-12-03: хаб — деревня-панорама как в Darkest Dungeon,
 * у каждой функции своё здание, все открыты сразу, уровней у зданий нет.
 * Порядок — слева направо на панораме (Пристань — у воды, справа).
 * Механики внутри зданий прорабатываются отдельно; здесь только названия и описания-заглушки.
 */
export type BuildingId = 'tower' | 'shop' | 'board' | 'pier';

export interface BuildingDef {
  id: BuildingId;
  /** Сюжетное название (решение автора: без подписи функции на панораме). */
  name: string;
  /** Что здесь делают — подзаголовок окна здания. */
  purpose: string;
}

export const BUILDINGS: readonly BuildingDef[] = [
  { id: 'tower', name: 'Башня мага', purpose: 'Прокачка персонажа за экспу и свитки для прокачки заклинаний' },
  { id: 'shop', name: 'Рыбная лавка', purpose: 'Продажа улова' },
  { id: 'board', name: 'Доска заказов', purpose: 'Квесты' },
  { id: 'pier', name: 'Пристань', purpose: 'Выбор локации и выход на рыбалку' },
];

export const buildingById = (id: BuildingId): BuildingDef => BUILDINGS.find((b) => b.id === id)!;

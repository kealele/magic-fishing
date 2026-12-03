import type { InventorySceneData } from '../../scenes/InventoryScene';
import type { BuildingPanel } from '../panels';

/**
 * Рыбная лавка (docs/hub.md): продажа улова — рабочая (решение автора 2026-12-03).
 * Свитки для прокачки заклинаний переехали в Башню мага (решение автора 2026-12-03).
 */
export const shopPanel: BuildingPanel = {
  tabs: [
    {
      label: 'Продать рыбу',
      // Продажа — та же сетка сумки (InventoryScene в режиме shop), вставленная в окно. При ресайзе она перестраивается сама.
      render: ({ scene, areaNow }) => {
        if (scene.scene.isActive('Inventory')) return;
        const data: InventorySceneData = { mode: 'shop', frame: areaNow };
        scene.scene.launch('Inventory', data);
      },
      close: (scene) => scene.scene.stop('Inventory'),
    },
  ],
};

import { services } from '../../services';
import { renderPlaceholder } from '../placeholder';
import type { BuildingPanel } from '../panels';

/**
 * Башня мага (docs/hub.md): прокачка персонажа за экспу (GAME_CONCEPT п. 6.1) и свитки для прокачки заклинаний
 * за голду (п. 6.2; перенесены сюда из лавки — решение автора 2026-12-03). Обе механики — заглушки, отдельный чат.
 */
export const towerPanel: BuildingPanel = {
  tabs: [
    {
      label: 'Прокачка',
      render: (ctx) => {
        const c = services.character;
        renderPlaceholder(ctx, 'Прокачка персонажа', [
          'Экспа улучшает общие умения мага:',
          '· больше времени на вываживание',
          '· меньше штраф за повтор заклинания',
          '· удача',
          '',
          `Сейчас: ур. ${c.level} · ${c.xp} эксп.`,
        ]);
      },
    },
    {
      label: 'Свитки',
      render: (ctx) => renderPlaceholder(ctx, 'Свитки заклинаний', [
        'Свитки со знаниями улучшают заклинания за голду:',
        '· множитель заклинания',
        '· меньше штраф за повтор',
        '',
        'Каждое заклинание качается отдельно — билд на любимых.',
      ]),
    },
  ],
};

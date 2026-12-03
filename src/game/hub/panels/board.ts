import { renderPlaceholder } from '../placeholder';
import type { BuildingPanel } from '../panels';

/** Доска заказов — квесты. В концепте механики ещё нет; прорабатывается отдельным чатом (docs/hub.md). */
export const boardPanel: BuildingPanel = {
  tabs: [
    {
      label: 'Заказы',
      render: (ctx) => renderPlaceholder(ctx, 'Квесты', ['Здесь будут заказы жителей деревни.', 'Какие бывают заказы и что за них дают — ещё не решено.']),
    },
  ],
};

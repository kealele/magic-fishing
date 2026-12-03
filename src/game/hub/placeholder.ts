import { THEME, css, textStyle } from '../theme';
import type { PanelContext } from './panels';

/**
 * Заглушка «В разработке» для вкладки здания: что здесь будет (по концепту).
 * Уходит, когда механика здания проработана.
 */
export function renderPlaceholder(ctx: PanelContext, title: string, lines: readonly string[]): void {
  const { scene, area: a, add } = ctx;
  const w = Math.min(a.width - 32, 560);
  const cx = a.x + a.width / 2;
  const badge = add(scene.add.text(cx, 0, 'В разработке', textStyle(15, css(THEME.near), { fontStyle: 'bold' })).setOrigin(0.5, 0));
  const head = add(scene.add.text(cx, 0, title, textStyle(26, THEME.text, { fontStyle: 'bold', align: 'center', wordWrap: { width: w } })).setOrigin(0.5, 0));
  const body = add(scene.add.text(cx, 0, lines.join('\n'), textStyle(17, THEME.textDim, { align: 'center', lineSpacing: 6, wordWrap: { width: w } })).setOrigin(0.5, 0));
  const h = badge.height + 10 + head.height + 16 + body.height;
  let y = a.y + Math.max(12, (a.height - h) / 2);
  const g = add(scene.add.graphics());
  g.lineStyle(2, THEME.near, 0.5).strokeRoundedRect(cx - badge.width / 2 - 12, y - 4, badge.width + 24, badge.height + 8, 10);
  badge.setY(y);
  y += badge.height + 10;
  head.setY(y);
  y += head.height + 16;
  body.setY(y);
}

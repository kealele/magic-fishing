import * as Phaser from 'phaser';
import { buildingById, type BuildingId } from '@core/content/buildings';
import type { Rect } from '@core/gesture/types';
import { BUILDING_PANELS, type BuildingTab, type PanelContext } from '../hub/panels';
import { THEME, textStyle } from '../theme';
import { Button } from '../ui/Button';

export interface BuildingSceneData {
  id: BuildingId;
}

/** Раскладка окна здания: окно, шапка, полоса вкладок, область содержимого. */
export function buildingWindowLayout(width: number, height: number, hasTabs: boolean): { win: Rect; tabsY: number; body: Rect } {
  const m = Math.round(Math.max(8, Math.min(width, height) * 0.02));
  const w = Math.min(1100, width - 2 * m);
  const h = Math.min(780, height - 2 * m);
  const win = { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: w, height: h };
  // узкое окно (телефон): подзаголовок переносится на вторую строку
  const headerH = w < 560 ? 100 : 76;
  const tabsH = hasTabs ? 52 : 0;
  const pad = 16;
  const tabsY = win.y + headerH;
  const body = { x: win.x + pad, y: tabsY + tabsH + 8, width: w - 2 * pad, height: h - headerH - tabsH - 8 - pad };
  return { win, tabsY, body };
}

/**
 * Окно здания поверх хаба (как в Darkest Dungeon): шапка с названием, вкладки, содержимое, «✕» / Esc.
 * Содержимое — в `src/game/hub/panels/<id>.ts`; сама сцена ничего о механиках зданий не знает.
 */
export class BuildingScene extends Phaser.Scene {
  private id: BuildingId = 'tower';
  private tab = 0;
  private chrome: Phaser.GameObjects.GameObject[] = [];
  private content: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Building');
  }

  create(data: BuildingSceneData): void {
    this.id = data.id;
    this.tab = 0;
    this.chrome = [];
    this.content = [];
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    const onResize = () => this.build();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      this.tabs[this.tab]?.close?.(this);
    });
    this.build();
  }

  private get tabs(): readonly BuildingTab[] {
    return BUILDING_PANELS[this.id].tabs;
  }

  private build(): void {
    for (const o of this.chrome) o.destroy();
    this.chrome = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.chrome.push(o); return o; };
    const W = this.scale.width, H = this.scale.height;
    this.cameras.main.setSize(W, H);
    const def = buildingById(this.id);
    const hasTabs = this.tabs.length > 1;
    const { win, tabsY } = buildingWindowLayout(W, H, hasTabs);

    add(this.add.rectangle(0, 0, W, H, 0x02080e, 0.62).setOrigin(0).setInteractive()); // хаб под окном не кликается
    const g = add(this.add.graphics());
    g.fillStyle(THEME.panel, 0.97).fillRoundedRect(win.x, win.y, win.width, win.height, 20);
    g.lineStyle(2, THEME.panelBorder, 0.9).strokeRoundedRect(win.x, win.y, win.width, win.height, 20);
    add(this.add.text(win.x + 24, win.y + 14, def.name, textStyle(28, THEME.text, { fontStyle: 'bold' })));
    add(this.add.text(win.x + 24, win.y + 50, def.purpose, textStyle(15, THEME.textDim, { wordWrap: { width: win.width - 110 } })));
    add(new Button(this, win.x + win.width - 34, win.y + 34, '✕', () => this.close(), { width: 44, height: 44, color: 0x8fb3c9 }));

    if (hasTabs) {
      const tw = Math.min(220, (win.width - 48 - 8 * (this.tabs.length - 1)) / this.tabs.length);
      this.tabs.forEach((t, i) => {
        const active = i === this.tab;
        const b = add(new Button(this, win.x + 24 + tw / 2 + i * (tw + 8), tabsY + 22, t.label, () => this.switchTab(i), { width: tw, height: 42, color: active ? THEME.accent : 0x4a6a80 }));
        b.setAlpha(active ? 1 : 0.75);
      });
      g.lineStyle(1, THEME.panelBorder, 0.6).lineBetween(win.x + 16, tabsY + 48, win.x + win.width - 16, tabsY + 48);
    }
    this.renderTab();
  }

  private renderTab(): void {
    for (const o of this.content) o.destroy();
    this.content = [];
    const hasTabs = this.tabs.length > 1;
    const areaNow = () => buildingWindowLayout(this.scale.width, this.scale.height, hasTabs).body;
    const ctx: PanelContext = {
      scene: this,
      area: areaNow(),
      areaNow,
      add: (o) => { this.content.push(o); return o; },
      refresh: () => this.renderTab(),
    };
    this.tabs[this.tab]?.render(ctx);
  }

  private switchTab(i: number): void {
    if (i === this.tab) return;
    this.tabs[this.tab]?.close?.(this);
    this.tab = i;
    this.build();
  }

  private close(): void {
    this.scene.stop(); // вкладка закрывается в shutdown
  }
}

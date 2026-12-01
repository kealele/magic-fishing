import * as Phaser from 'phaser';
import { BALANCE } from '@core/content/balance';
import { LAKE_FISH } from '@core/content/fish';
import { CAST_SIGILS, type SigilDef } from '@core/content/sigils';
import { castBonusTimeSec, castGrade, castQuality, rollFish } from '@core/fishing/cast';
import type { Point } from '@core/gesture/types';
import type { Layout } from '../layout';
import { services } from '../services';
import { THEME, css, textStyle } from '../theme';
import { burst, floatText } from '../view/fx';
import { strokePolyline } from '../view/draw';
import { drawSigilIcon, fitPath } from '../view/sigilIcon';
import { DrawingScene } from './DrawingScene';

export interface FightSceneData {
  fish: ReturnType<typeof rollFish>;
  castQuality: number;
  timeLimitSec: number;
}

type State = 'ready' | 'drawing' | 'casting';

/** Где кончик удочки (маг стоит на берегу слева). */
export const rodTip = (l: Layout): Point => ({ x: l.draw.x + 16, y: l.waterY - Math.min(90, l.draw.height * 0.12) });

/**
 * Заброс (GAME_CONCEPT, п. 5): на экране простая фигура, чем быстрее её повторишь — тем лучше заброс.
 * Качество влияет на время вываживания и на размер/редкость рыбы.
 */
export class CastScene extends DrawingScene {
  private target!: SigilDef;
  private state: State = 'ready';
  private shownAt = 0;
  private ghost!: Phaser.GameObjects.Graphics;
  private side!: Phaser.GameObjects.Graphics;
  private title!: Phaser.GameObjects.Text;
  private targetName!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private watch!: Phaser.GameObjects.Text;
  private hud!: Phaser.GameObjects.Text;
  private gold!: Phaser.GameObjects.Text;
  private line!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Cast');
  }

  create(): void {
    this.setupDrawing();
    this.state = 'ready';
    this.target = Phaser.Utils.Array.GetRandom(CAST_SIGILS);
    this.ghost = this.add.graphics().setAlpha(0);
    this.side = this.add.graphics();
    this.line = this.add.graphics().setDepth(5);
    this.title = this.add.text(0, 0, 'Заброс', textStyle(22, THEME.textDim)).setOrigin(0.5, 0);
    this.targetName = this.add.text(0, 0, this.target.name, textStyle(30, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 0);
    this.hint = this.add.text(0, 0, this.target.hint, textStyle(16, THEME.textDim, { align: 'center' })).setOrigin(0.5, 0);
    this.watch = this.add.text(0, 0, '', textStyle(34, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 0);
    this.hud = this.add.text(0, 0, 'Повтори фигуру заклинания как можно быстрее — рисуй в любом месте зоны', textStyle(20, THEME.text));
    this.gold = this.add.text(0, 0, '', textStyle(22, '#ffd36b', { fontStyle: 'bold' })).setOrigin(1, 0);
    this.gold.setText(`${services.gold} зол.`);
    this.onLayout(this.layout);
    this.capture.setEnabled(false);
    this.watch.setText('Готовься…');
    this.time.delayedCall(700, () => this.reveal());
  }

  override update(time: number, delta: number): void {
    super.update(time, delta);
    if (this.state === 'drawing') {
      const sec = (performance.now() - this.shownAt) / 1000;
      const q = castQuality(sec * 1000);
      this.watch.setText(`${sec.toFixed(1)} с`).setColor(css(castGrade(q).color));
    }
  }

  protected onLayout(l: Layout): void {
    const s = l.side;
    this.side.clear();
    this.side.fillStyle(THEME.panel, 0.85).fillRoundedRect(s.x, s.y, s.width, s.height, 16);
    this.side.lineStyle(2, THEME.panelBorder, 0.8).strokeRoundedRect(s.x, s.y, s.width, s.height, 16);
    const cx = s.x + s.width / 2;
    if (l.portrait) {
      const icon = { x: s.x + 10, y: s.y + 10, width: s.height - 20, height: s.height - 20 };
      drawSigilIcon(this.side, this.target.path, icon, THEME.accent, 1, 3);
      const tx = icon.x + icon.width + (s.width - icon.width) / 2;
      this.title.setPosition(tx, s.y + 10);
      this.targetName.setPosition(tx, s.y + 36);
      this.hint.setPosition(tx, s.y + 76).setWordWrapWidth(s.width - icon.width - 40);
      this.watch.setPosition(tx, s.y + s.height - 52);
    } else {
      const size = Math.min(s.width - 40, s.height * 0.4);
      drawSigilIcon(this.side, this.target.path, { x: cx - size / 2, y: s.y + 60, width: size, height: size }, THEME.accent, 1, 4);
      this.title.setPosition(cx, s.y + 16);
      this.targetName.setPosition(cx, s.y + 70 + size);
      this.hint.setPosition(cx, s.y + 112 + size).setWordWrapWidth(s.width - 30);
      this.watch.setPosition(cx, s.y + s.height - 70);
    }
    this.hud.setPosition(l.hud.x + 12, l.hud.y + 12).setWordWrapWidth(l.hud.width - 180);
    this.gold.setPosition(l.hud.x + l.hud.width - 12, l.hud.y + 12);
    this.drawGhost();
  }

  private drawGhost(): void {
    const d = this.layout.draw;
    const size = Math.min(d.width, d.height) * 0.5;
    this.ghost.clear();
    const r = { x: d.x + d.width / 2 - size / 2, y: d.y + d.height / 2 - size / 2 + d.height * 0.05, width: size, height: size };
    const pts = fitPath(this.target.path, r);
    this.ghost.lineStyle(26, THEME.accent, 0.06);
    strokePolyline(this.ghost, pts);
    this.ghost.lineStyle(4, THEME.accent, 0.35);
    strokePolyline(this.ghost, pts);
    this.ghost.fillStyle(0xffffff, 0.6).fillCircle(pts[0]!.x, pts[0]!.y, 7);
  }

  private reveal(): void {
    this.state = 'drawing';
    this.shownAt = performance.now();
    this.capture.setEnabled(true);
    this.tweens.add({ targets: this.ghost, alpha: 1, duration: 200 });
    this.tweens.add({ targets: this.ghost, alpha: 0.55, duration: 700, yoyo: true, repeat: -1, delay: 200 });
  }

  protected onStroke(points: Point[]): void {
    if (this.state !== 'drawing') return;
    const elapsed = performance.now() - this.shownAt;
    const r = services.recognize('cast', points, this.target.id);
    const mid = { x: this.layout.draw.x + this.layout.draw.width / 2, y: this.layout.draw.y + this.layout.draw.height * 0.25 };
    if (r.outcome === 'match' && r.id === this.target.id) {
      this.success(points, r.candidates[0]!.snapped, elapsed);
      return;
    }
    this.strokes.fail(points);
    this.shake.add(0.15);
    if (r.outcome === 'match') floatText(this, mid.x, mid.y, `Это «${CAST_SIGILS.find((s) => s.id === r.id)?.name}», а нужен «${this.target.name}»`, css(THEME.fail), 22);
    else if (r.outcome === 'near' && r.id === this.target.id) floatText(this, mid.x, mid.y, 'Почти! Ещё раз', css(THEME.near), 26);
    else floatText(this, mid.x, mid.y, 'Не распознано', css(THEME.fail), 24);
  }

  private success(drawn: Point[], snapped: Point[], elapsedMs: number): void {
    this.state = 'casting';
    this.capture.setEnabled(false);
    this.tweens.killTweensOf(this.ghost);
    this.tweens.add({ targets: this.ghost, alpha: 0, duration: 200 });
    const q = castQuality(elapsedMs);
    const grade = castGrade(q);
    const c = this.strokes.snap(drawn, snapped, THEME.accent);
    burst(this, c.x, c.y, THEME.accent, 24, 260);
    this.shake.add(0.25);
    this.watch.setText(`${(elapsedMs / 1000).toFixed(2)} с`);
    floatText(this, c.x, c.y - 40, grade.label, css(grade.color), 32, 80);
    const bonus = castBonusTimeSec(q);
    floatText(this, c.x, c.y + 10, `+${bonus.toFixed(1)} с на вываживание`, css(THEME.accent), 20, 50);
    this.throwBobber(q, () => {
      const fish = rollFish(LAKE_FISH, q, Math.random);
      const data: FightSceneData = { fish, castQuality: q, timeLimitSec: BALANCE.fight.baseTimeSec + bonus };
      this.scene.start('Fight', data);
    });
  }

  /** Поплавок летит по дуге: чем лучше заброс, тем дальше. Затем поклёвка. */
  private throwBobber(q: number, onBite: () => void): void {
    const l = this.layout;
    const tip = rodTip(l);
    const land = { x: l.draw.x + l.draw.width * (0.3 + 0.55 * q), y: l.waterY + 4 };
    const bob = this.add.container(tip.x, tip.y).setDepth(6);
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1).fillCircle(0, -4, 7);
    g.fillStyle(0xff4d4d, 1).fillCircle(0, 4, 7);
    bob.add(g);
    const p = { t: 0 };
    const peak = Math.min(tip.y, land.y) - l.draw.height * 0.25;
    this.tweens.add({
      targets: p, t: 1, duration: 650, ease: 'Sine.Out',
      onUpdate: () => {
        const t = p.t;
        bob.x = Phaser.Math.Linear(tip.x, land.x, t);
        bob.y = (1 - t) * (1 - t) * tip.y + 2 * (1 - t) * t * peak + t * t * land.y;
        this.drawLine(tip, bob);
      },
      onComplete: () => {
        burst(this, land.x, land.y, 0x9fe8ff, 12, 120);
        this.time.delayedCall(650, () => {
          floatText(this, land.x, land.y - 40, 'Клюёт!', '#ffe066', 34, 50);
          this.tweens.add({ targets: bob, y: land.y + 14, duration: 90, yoyo: true, repeat: 3, onUpdate: () => this.drawLine(tip, bob) });
          this.time.delayedCall(800, onBite);
        });
      },
    });
  }

  private drawLine(tip: Point, bob: { x: number; y: number }): void {
    this.line.clear().lineStyle(1.5, 0xdfefff, 0.7).lineBetween(tip.x, tip.y, bob.x, bob.y);
  }
}

import * as Phaser from 'phaser';
import { FIGHT_SIGILS } from '@core/content/sigils';
import { SPELLS, spellBySigil, type SpellDef } from '@core/content/spells';
import { Fight, type FightEvent } from '@core/fishing/fight';
import type { Point, Rect } from '@core/gesture/types';
import type { Layout } from '../layout';
import { services } from '../services';
import { THEME, css } from '../theme';
import { Button } from '../ui/Button';
import { FightHud } from '../view/FightHud';
import { FishView } from '../view/FishView';
import { burst, floatText } from '../view/fx';
import { SpellBook } from '../view/SpellBook';
import { rodTip, type FightSceneData } from './CastScene';
import { DrawingScene } from './DrawingScene';

export interface ResultSceneData {
  fight: Fight;
}

/**
 * Вываживание (GAME_CONCEPT п. 4, docs/fight.md): игрок рисует сигилы из книги заклинаний,
 * заклинания снимают HP рыбы и набирают множитель цены. Время идёт и во время рисования.
 */
export class FightScene extends DrawingScene {
  private fight!: Fight;
  private fish!: FishView;
  private hud!: FightHud;
  private book!: SpellBook;
  private line!: Phaser.GameObjects.Graphics;
  private reelBtn!: Button;
  private ended = false;

  constructor() {
    super('Fight');
  }

  create(data: FightSceneData): void {
    this.setupDrawing();
    this.ended = false;
    this.fight = new Fight(data.fish, { timeLimitSec: data.timeLimitSec });
    services.currentFight = this.fight;
    this.line = this.add.graphics().setDepth(9);
    this.fish = new FishView(this, data.fish.species, data.fish.sizeT, this.waterArea(this.layout));
    this.hud = new FightHud(this, this.fight);
    this.book = new SpellBook(this, SPELLS);
    this.reelBtn = new Button(this, 0, 0, 'Вытащить [Пробел]', () => this.fight.reelIn(), { width: 210, height: 46, color: 0xffe066, key: 'SPACE' });
    this.reelBtn.setDepth(30).setVisible(false);
    this.onLayout(this.layout);
    this.refreshBook();
    const off = this.fight.on((e) => this.onFightEvent(e));
    this.events.once('shutdown', () => { off(); this.fish.destroy(); services.currentFight = null; });
    floatText(this, this.layout.draw.x + this.layout.draw.width / 2, this.layout.waterY + 60, 'Ослабь рыбу заклинаниями!', css(THEME.accent), 28, 40);
  }

  override update(time: number, delta: number): void {
    super.update(time, delta);
    this.fight.update(delta);
    this.fish.update(delta);
    this.hud.update(delta);
    const tip = rodTip(this.layout);
    const m = this.fish.mouth();
    const tension = this.fight.phase === 'fighting' ? Math.sin(time / 90) * 3 : 0;
    this.line.clear().lineStyle(1.5, 0xdfefff, 0.75);
    this.line.beginPath();
    this.line.moveTo(tip.x, tip.y);
    const mx = (tip.x + m.x) / 2, my = Math.max(tip.y, m.y) - 20 + tension;
    for (let i = 1; i <= 16; i++) {
      const t = i / 16;
      this.line.lineTo((1 - t) * (1 - t) * tip.x + 2 * (1 - t) * t * mx + t * t * m.x, (1 - t) * (1 - t) * tip.y + 2 * (1 - t) * t * my + t * t * m.y);
    }
    this.line.strokePath();
  }

  protected onLayout(l: Layout): void {
    this.hud?.layout(l.hud, l.portrait);
    this.book?.layout(l.side, l.portrait);
    this.fish?.setArea(this.waterArea(l));
    this.refreshBook();
    this.reelBtn?.setPosition(l.draw.x + l.draw.width / 2, l.draw.y + l.draw.height - 40);
  }

  protected override isBlocked(x: number, y: number): boolean {
    if (!this.reelBtn?.visible) return false;
    const b = this.reelBtn.getBounds();
    return b.contains(x, y);
  }

  private waterArea(l: Layout): Rect {
    const top = l.waterY + 40;
    return { x: l.draw.x + 60, y: top, width: l.draw.width - 120, height: l.draw.y + l.draw.height - top - 40 };
  }

  private refreshBook(): void {
    if (!this.book || !this.fight) return;
    this.book.refresh((s) => this.fight.previewMultiplier(s), (s) => this.fight.timesUsed(s.id));
  }

  protected onStroke(points: Point[]): void {
    if (!this.fight.isActive) { this.strokes.clearLive(); return; }
    const r = services.recognize('fight', points, null);
    const d = this.layout.draw;
    const msgAt = { x: d.x + d.width / 2, y: this.layout.waterY - 10 };
    if (r.outcome === 'match' && r.id) {
      const spell = spellBySigil(r.id);
      const cand = r.candidates.find((c) => c.id === r.id);
      if (spell && cand) { this.castSpell(spell, points, cand.snapped); return; }
    }
    if (r.outcome === 'near' && r.id) {
      const cand = r.candidates.find((c) => c.id === r.id);
      this.strokes.fail(points, THEME.near);
      if (cand) this.strokes.ghost(cand.snapped);
      const name = FIGHT_SIGILS.find((s) => s.id === r.id)?.name ?? r.id;
      floatText(this, msgAt.x, msgAt.y, `Почти! Похоже на «${name}»`, css(THEME.near), 24);
      return;
    }
    this.strokes.fail(points);
    this.shake.add(0.1);
    floatText(this, msgAt.x, msgAt.y, 'Не распознано', css(THEME.fail), 22);
  }

  private castSpell(spell: SpellDef, drawn: Point[], snapped: Point[]): void {
    // Эффект применяется сразу (честно к таймеру), визуал — с задержкой полёта снаряда.
    const res = this.fight.cast(spell);
    if (!res) return;
    const c = this.strokes.snap(drawn, snapped, spell.color);
    burst(this, c.x, c.y, spell.color, 14, 200);
    const orb = this.add.image(c.x, c.y, 'glow').setTint(spell.color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.9).setDepth(60);
    const trail = this.add.particles(0, 0, 'glow', {
      follow: orb, lifespan: 300, scale: { start: 0.4, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: spell.color, blendMode: Phaser.BlendModes.ADD, frequency: 16,
    }).setDepth(59);
    this.tweens.add({
      targets: orb, x: this.fish.x, y: this.fish.y, duration: 260, ease: 'Quad.In',
      onComplete: () => {
        orb.destroy();
        trail.stop();
        this.time.delayedCall(400, () => trail.destroy());
        this.fish.hit();
        burst(this, this.fish.x, this.fish.y, spell.color, 10 + spell.tier * 8, 160 + spell.tier * 60, spell.tier === 3 ? 'spark' : 'glow');
        this.shake.add(0.15 + spell.tier * 0.1);
        floatText(this, this.fish.x, this.fish.y - 50, `+${trimNum(res.entry.gained)}×`, '#ffe066', 30, 70);
        if (res.damage > 0) floatText(this, this.fish.x + 60, this.fish.y - 10, `−${res.damage}`, '#ff8a8a', 22, 50);
        this.hud.popMultiplier();
      },
    });
    this.book.flash(spell.id, () => this.refreshBook());
    this.refreshBook();
  }

  private onFightEvent(e: FightEvent): void {
    if (e.type !== 'phase') return;
    const d = this.layout.draw;
    if (e.phase === 'stunned') {
      this.fish.setStunned(true);
      this.reelBtn.setVisible(true).setScale(0.5);
      this.tweens.add({ targets: this.reelBtn, scale: 1, duration: 250, ease: 'Back.Out' });
      floatText(this, d.x + d.width / 2, this.layout.waterY + 50, 'Оглушена! Добирай множитель', '#fff3a0', 30, 40);
      return;
    }
    if (this.ended) return;
    this.ended = true;
    this.capture.setEnabled(false);
    this.strokes.clearLive();
    this.reelBtn.setVisible(false);
    const caught = e.phase === 'caught';
    floatText(this, d.x + d.width / 2, this.layout.waterY + 50, caught ? 'Поймана!' : 'Сорвалась…', caught ? '#9dff9d' : '#ff8a8a', 40, 30);
    this.fish.exit(caught, () => {
      const data: ResultSceneData = { fight: this.fight };
      this.scene.launch('Result', data);
    });
  }
}

const trimNum = (v: number): string => String(Math.round(v * 1000) / 1000);

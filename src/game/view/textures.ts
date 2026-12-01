import type * as Phaser from 'phaser';

/** Процедурные текстуры (вместо ассетов): мягкая светящаяся точка для частиц и снарядов. */
export function createTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('glow')) {
    const size = 64;
    const tex = scene.textures.createCanvas('glow', size, size)!;
    const ctx = tex.getContext();
    const grd = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  }
  if (!scene.textures.exists('spark')) {
    const size = 16;
    const tex = scene.textures.createCanvas('spark', size, size)!;
    const ctx = tex.getContext();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(size / 2, 0); ctx.lineTo(size * 0.62, size * 0.38); ctx.lineTo(size, size / 2); ctx.lineTo(size * 0.62, size * 0.62);
    ctx.lineTo(size / 2, size); ctx.lineTo(size * 0.38, size * 0.62); ctx.lineTo(0, size / 2); ctx.lineTo(size * 0.38, size * 0.38);
    ctx.closePath();
    ctx.fill();
    tex.refresh();
  }
}

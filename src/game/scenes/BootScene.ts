import * as Phaser from 'phaser';
import { createTextures } from '../view/textures';

/** Подготовка общих ресурсов и запуск хаба (фон рыбалки запускается с вылазкой — src/game/flow.ts). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    createTextures(this);
    this.scene.start('Hub');
  }
}

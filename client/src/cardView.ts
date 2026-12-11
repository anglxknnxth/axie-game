// Card faces in Phaser: the same canvas drawing as the Card Explorer, as a texture.
import Phaser from "phaser";
import type { Card } from "@game/engine";
import { artKey, CARD_CH, CARD_CW, cardCanvas } from "./cardArt";
import { txt } from "./ui";

/** Hand card size on the 1280x720 board. */
export const CARD_W = 126, CARD_H = Math.round((126 * CARD_CH) / CARD_CW);

/** Screen pixels per board pixel (window size x device pixel ratio). */
function pixelScale(scene: Phaser.Scene) {
  const s = scene.scale.displaySize.width / scene.scale.gameSize.width || 1;
  return Math.max(1, s * (window.devicePixelRatio || 1));
}

/** The card face drawn at the exact pixel size it shows at (a big image shrunk down looks blurry). */
export function cardTexture(scene: Phaser.Scene, card: Card, displayW = CARD_W) {
  const dpr = Math.min(4, Math.max(0.4, (displayW / CARD_CW) * pixelScale(scene)));
  const key = `card:${card.id}:${dpr.toFixed(2)}`;
  if (!scene.textures.exists(key)) {
    const art = scene.textures.exists(artKey(card)) ? (scene.textures.get(artKey(card)).getSourceImage() as HTMLImageElement) : null;
    scene.textures.addCanvas(key, cardCanvas(card, dpr, art));
  }
  return key;
}

/** A card face, origin = center, sized CARD_W x CARD_H. `owner` is the 1-based critter number. */
export function drawCard(scene: Phaser.Scene, card: Card, owner: number): Phaser.GameObjects.Container {
  const img = scene.add.image(0, 0, cardTexture(scene, card)).setDisplaySize(CARD_W, CARD_H);
  const ox = -CARD_W / 2 + 12, oy = -CARD_H / 2 + 12;
  const badge = scene.add.circle(ox, oy, 11, 0x1b1530).setStrokeStyle(2, 0xffe27a);
  const n = txt(scene, ox, oy, String(owner), 12, "#ffe27a", { fontStyle: "bold" }).setOrigin(0.5);
  const box = scene.add.container(0, 0, owner > 0 ? [img, badge, n] : [img]);
  if (owner <= 0) { badge.destroy(); n.destroy(); }
  box.setSize(CARD_W, CARD_H);
  return box;
}

/** Small planned card shown above a critter, with its play order. */
export function miniCard(scene: Phaser.Scene, card: Card, order: number): Phaser.GameObjects.Container {
  const w = 48, h = Math.round((w * CARD_CH) / CARD_CW);
  const img = scene.add.image(0, 0, cardTexture(scene, card, w)).setDisplaySize(w, h);
  const c = scene.add.circle(w / 2 - 4, -h / 2 + 6, 9, 0xffe27a).setStrokeStyle(2, 0x2a1f3d);
  const t = txt(scene, w / 2 - 4, -h / 2 + 6, String(order), 11, "#2a1f3d", { fontStyle: "bold" }).setOrigin(0.5);
  return scene.add.container(0, 0, [img, c, t]).setSize(w, h);
}

/** Face-down card (AI hand). */
export function cardBack(scene: Phaser.Scene, w = 22, h = 31) {
  const g = scene.add.graphics();
  g.fillStyle(0x1d2550); g.fillRoundedRect(-w / 2, -h / 2, w, h, 4);
  g.fillStyle(0x3d55b0); g.fillRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 3);
  g.lineStyle(1.5, 0xe58cf5, 0.9); g.strokeCircle(0, 0, w * 0.24);
  g.fillStyle(0xe58cf5, 0.9); g.fillCircle(0, 0, w * 0.1);
  return g;
}

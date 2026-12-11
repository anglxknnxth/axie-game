// Shared Phaser UI bits: crisp text and class badges.
import Phaser from "phaser";
import type { CardClass } from "@game/engine";
import { drawClassIcon } from "./critterArt";
import { CLASS_COLOR, FONT, shade } from "./theme";

export type TextOpts = Phaser.Types.GameObjects.Text.TextStyle;

export function txt(scene: Phaser.Scene, x: number, y: number, s: string, size: number, color = "#ffffff", opts: TextOpts = {}) {
  return scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, resolution: 2, ...opts });
}

/** Class-colored disc with the white class symbol. */
export function classBadge(scene: Phaser.Scene, cls: CardClass, r: number) {
  const g = scene.add.graphics();
  g.fillStyle(shade(CLASS_COLOR[cls], -0.45)); g.fillCircle(0, 0, r + 2);
  g.fillStyle(CLASS_COLOR[cls]); g.fillCircle(0, 0, r);
  drawClassIcon(g, cls, r * 0.62);
  return g;
}

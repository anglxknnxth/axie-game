import Phaser from "phaser";
import { createRng } from "@game/engine";

class BootScene extends Phaser.Scene {
  create() {
    const roll = createRng(1)().toFixed(3);
    this.add.text(this.scale.width / 2, this.scale.height / 2, `Engine connected (rng ${roll})`, {
      fontFamily: "sans-serif", fontSize: "28px", color: "#ffffff",
    }).setOrigin(0.5);
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: "#1b1530",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 1280, height: 720 },
  scene: [BootScene],
});

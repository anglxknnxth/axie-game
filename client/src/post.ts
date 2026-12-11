// Short-lived screen effects for the world camera (WebGL, "High effects" only). Nothing stays on between
// moments, so the colors stay bright and clean: a bloom swell on crits, a red grade for the Blood Moon and
// darker edges while someone is in Last Stand. Nothing here moves or zooms the view.
import Phaser from "phaser";

export class Post {
  private vignette?: Phaser.FX.Vignette;

  constructor(private s: Phaser.Scene, private cam: Phaser.Cameras.Scene2D.Camera, private on: boolean) {}

  private get fx() { return this.on ? this.cam.postFX : null; }

  /** Bloom swell on a critical hit. */
  crit(ms = 280) {
    const fx = this.fx;
    if (!fx) return;
    const bl = fx.addBloom(0xffffff, 1, 1, 1, 0.5, 4);
    this.s.tweens.addCounter({
      from: 0.5, to: 0, duration: ms, ease: "Quad.out",
      onUpdate: (t) => { bl.strength = t.getValue() ?? 0; },
      onComplete: () => fx.remove(bl),
    });
  }

  /** Red grade swell (Blood Moon). */
  blood(ms = 900) {
    const fx = this.fx;
    if (!fx) return;
    const g = fx.addColorMatrix();
    this.s.tweens.addCounter({
      from: 1, to: 0, duration: ms, ease: "Sine.in",
      onUpdate: (t) => {
        const v = t.getValue() ?? 0;
        g.reset();
        g.multiply([1 + v * 0.35, 0, 0, 0, 0, 0, 1 - v * 0.45, 0, 0, 0, 0, 0, 1 - v * 0.45, 0, 0, 0, 0, 0, 1, 0]);
      },
      onComplete: () => fx.remove(g as unknown as Phaser.FX.Controller),
    });
  }

  /** Darker edges while a critter is close to death. */
  tension(on: boolean) {
    const fx = this.fx;
    if (!fx) return;
    if (on && !this.vignette) {
      const v = (this.vignette = fx.addVignette(0.5, 0.5, 0.9, 0));
      this.s.tweens.add({ targets: v, strength: 0.28, duration: 600 });
    } else if (!on && this.vignette) {
      const v = this.vignette;
      this.vignette = undefined;
      this.s.tweens.add({ targets: v, strength: 0, duration: 600, onComplete: () => fx.remove(v) });
    }
  }
}

// Battle timing (hit-stop, slow motion) and a separate UI camera, so post effects (post.ts) only touch the
// world and the HUD stays crisp. The camera itself never moves.
import Phaser from "phaser";

const W = 1280, H = 720;

/** World objects by depth; the rest is HUD (see battleScene depths). */
export const isUiDepth = (d: number) => d >= 900 && !(d >= 1400 && d < 1600);

export class Stage {
  readonly cam: Phaser.Cameras.Scene2D.Camera;
  readonly ui: Phaser.Cameras.Scene2D.Camera;
  private slows: { until: number; scale: number }[] = [];
  private timer = 0;

  constructor(private s: Phaser.Scene) {
    this.cam = s.cameras.main;
    this.ui = s.cameras.add(0, 0, W, H, false, "ui");
    s.events.on(Phaser.Scenes.Events.PRE_RENDER, this.split, this);
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      s.events.off(Phaser.Scenes.Events.PRE_RENDER, this.split, this);
      window.clearTimeout(this.timer);
      s.tweens.timeScale = 1; s.time.timeScale = 1;
    });
  }

  /** Every top-level object is drawn by exactly one camera. */
  private split() {
    const mainId = this.cam.id, uiId = this.ui.id;
    for (const o of this.s.children.list) {
      const d = (o as unknown as { depth: number }).depth ?? 0;
      o.cameraFilter = isUiDepth(d) ? mainId : uiId;
    }
  }

  /** Time scale for `ms` real milliseconds (the lowest active one wins). 0.02 = hit-stop, 0.4 = slow motion. */
  slow(scale: number, ms: number) {
    this.slows.push({ until: performance.now() + ms, scale });
    this.retime();
  }
  private retime() {
    const now = performance.now();
    this.slows = this.slows.filter((x) => x.until > now);
    const k = this.slows.reduce((m, x) => Math.min(m, x.scale), 1);
    this.s.tweens.timeScale = k;
    this.s.time.timeScale = k;
    window.clearTimeout(this.timer);
    if (this.slows.length) {
      const next = Math.min(...this.slows.map((x) => x.until)) - now;
      this.timer = window.setTimeout(() => { if (this.s.sys.isActive()) this.retime(); }, Math.max(5, next));
    }
  }
  /** Freeze frame on impact. */
  hitStop(ms: number) { this.slow(0.02, ms); }
}

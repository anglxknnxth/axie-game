// Dynamic lights (Phaser Light2D): projectiles carry a moving light, impacts flash, the arena has a warm ambient.
// Critters and the floor have normal maps, so a fire bolt really lights up the side of the critter it passes.
// Textures are already lit by the key light (paint.ts), so the ambient stays near white and lights only add.
import Phaser from "phaser";
import { hiFx } from "./quality";

const MAX = 9; // Phaser's default limit is 10 lights per scene

export class Lighting {
  readonly on: boolean;
  private live = 0;

  constructor(private s: Phaser.Scene, ambient = 0xffffff) {
    this.on = hiFx(s);
    if (this.on) s.lights.enable().setAmbientColor(ambient);
  }

  /** Lets lights shade these sprites (they need a normal map, else they light flat). */
  apply(objs: Phaser.GameObjects.GameObject[]) {
    if (!this.on) return;
    for (const o of objs) (o as Phaser.GameObjects.Image).setPipeline?.("Light2D");
  }

  private add(x: number, y: number, radius: number, color: number, intensity: number) {
    if (!this.on || this.live >= MAX) return null;
    this.live++;
    return this.s.lights.addLight(x, y, radius, color, intensity);
  }
  private drop(l: Phaser.GameObjects.Light) {
    this.live--;
    this.s.lights.removeLight(l);
  }

  /** A short light burst (impacts, muzzle flashes). `ms` is already speed-adjusted by the caller. */
  flash(x: number, y: number, color: number, radius = 220, intensity = 2.2, ms = 320) {
    const l = this.add(x, y, radius, color, intensity);
    if (!l) return;
    this.s.tweens.add({ targets: l, intensity: 0, radius: radius * 1.25, duration: ms, ease: "Quad.in", onComplete: () => this.drop(l) });
  }

  /** A light that follows an object until stop() (projectiles, glowing windups). */
  follow(obj: { x: number; y: number }, color: number, radius = 170, intensity = 1.6) {
    const l = this.add(obj.x, obj.y, radius, color, intensity);
    if (!l) return { stop: () => undefined };
    const upd = () => l.setPosition(obj.x, obj.y);
    this.s.events.on(Phaser.Scenes.Events.UPDATE, upd);
    let done = false;
    return {
      stop: () => {
        if (done) return;
        done = true;
        this.s.events.off(Phaser.Scenes.Events.UPDATE, upd);
        this.s.tweens.add({ targets: l, intensity: 0, duration: 140, onComplete: () => this.drop(l) });
      },
    };
  }
}

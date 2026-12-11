// Planning helpers drawn over the arena: dashed target arrows, reason tags ("Aroma"...) and the damage preview.
import Phaser from "phaser";
import type { AttackPreview } from "@game/engine";
import { BATTLE } from "./theme";
import { txt } from "./ui";

type Spot = { x: number; y: number };
type Arrow = { from: Spot; to: Spot; color: number; alpha: number; tag?: string };

const REASON: Record<string, string> = {
  aroma: "Aroma", stench: "Stench", fastest: "fastest", furthest: "furthest", skipClosest: "skips closest",
  skipLastStand: "skips Last Stand", injured: "lowest HP", lowestShield: "lowest shield", idle: "no cards",
};
export const reasonLabel = (r?: string) => (r ? REASON[r] ?? `${r} first` : "");

/** Point on a quadratic curve from a to b that bows upward. */
function curve(a: Spot, b: Spot, t: number) {
  const cx = (a.x + b.x) / 2, cy = Math.min(a.y, b.y) - 70 - Math.abs(a.x - b.x) * 0.08;
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y };
}

export class PlanAid {
  private g: Phaser.GameObjects.Graphics;
  private tags: Phaser.GameObjects.GameObject[] = [];
  private arrows: Arrow[] = [];
  private rings: { at: Spot; color: number }[] = [];
  private hint: Arrow | null = null;
  private preview: Phaser.GameObjects.Container | null = null;
  private t = 0;

  constructor(private scene: Phaser.Scene, private spotOf: (id: string) => Spot) {
    this.g = scene.add.graphics().setDepth(880);
    const tick = (_: number, dt: number) => { this.t += dt / 1000; this.draw(); };
    scene.events.on("update", tick);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off("update", tick));
  }

  /** One arrow per ally with attack cards picked; a ring under allies with only self-cast cards. */
  setPlan(previews: { critter: string; list: AttackPreview[] }[]) {
    for (const o of this.tags) o.destroy();
    this.tags = []; this.arrows = []; this.rings = [];
    for (const { critter, list } of previews) {
      if (!list.length) continue;
      const hit = list.find((p) => p.target);
      const from = this.lift(this.spotOf(critter));
      if (!hit) { this.rings.push({ at: this.spotOf(critter), color: 0x7dffa0 }); continue; }
      const to = this.lift(this.spotOf(hit.target!));
      const tag = reasonLabel(hit.reason);
      this.arrows.push({ from, to, color: BATTLE.gold, alpha: 1, tag });
      if (tag) {
        const mid = curve(from, to, 0.5);
        const t = txt(this.scene, mid.x, mid.y - 12, tag, 13, "#1b1530", { fontStyle: "bold", backgroundColor: "#ffe27a", padding: { x: 6, y: 2 } })
          .setOrigin(0.5).setDepth(882);
        this.tags.push(t);
      }
    }
  }

  /** Faint arrow from a hovered enemy to the ally it will most likely hit. */
  setHint(from?: string, to?: string) {
    this.hint = from && to ? { from: this.lift(this.spotOf(from)), to: this.lift(this.spotOf(to)), color: BATTLE.foe, alpha: 0.7 } : null;
  }

  /** Damage this card would do, shown over its target while the card is hovered. */
  showDamage(p?: AttackPreview) {
    this.preview?.destroy(); this.preview = null;
    if (!p?.target || p.damage <= 0) return;
    const at = this.spotOf(p.target);
    const edge = p.edge > 0 ? "▲" : p.edge < 0 ? "▼" : "";
    const main = `~${p.damage}${p.strikes > 1 ? ` x${p.strikes}` : ""}`;
    const items: Phaser.GameObjects.GameObject[] = [];
    const t = txt(this.scene, 0, 0, main, 30, "#ffffff", { fontStyle: "bold", stroke: "#3a0a0a", strokeThickness: 7 }).setOrigin(0.5);
    items.push(t);
    if (edge) items.push(txt(this.scene, t.width / 2 + 12, 0, edge, 22, p.edge > 0 ? "#7dff8a" : "#ff8a7a", { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 5 }).setOrigin(0.5));
    if (p.ignoreShield) items.push(txt(this.scene, 0, 26, "ignores shield", 13, "#bfe2ff", { fontStyle: "bold", stroke: "#0a2a55", strokeThickness: 4 }).setOrigin(0.5));
    this.preview = this.scene.add.container(at.x, at.y - 150, items).setDepth(1450).setScale(0.6).setAlpha(0);
    this.scene.tweens.add({ targets: this.preview, scale: 1, alpha: 1, duration: 140, ease: "Back.out" });
  }

  clear() {
    this.setPlan([]); this.setHint(); this.showDamage();
  }

  private lift(s: Spot): Spot { return { x: s.x, y: s.y - 30 }; }

  private draw() {
    const g = this.g;
    g.clear();
    for (const r of this.rings) {
      const k = 1 + Math.sin(this.t * 4) * 0.06;
      g.lineStyle(3, r.color, 0.8); g.strokeEllipse(r.at.x, r.at.y + 40, 118 * k, 34 * k);
    }
    for (const a of [...this.arrows, ...(this.hint ? [this.hint] : [])]) this.arrow(a);
  }

  /** Marching dashes along the curve and a head at the target. */
  private arrow(a: Arrow) {
    const g = this.g, n = 48, dash = 0.045, shift = (this.t * 0.35) % (dash * 2);
    g.lineStyle(7, 0x1b1530, 0.35 * a.alpha);
    this.path(a, 0, 0.93, n);
    for (let s = -dash * 2 + shift; s < 0.93; s += dash * 2) {
      const s0 = Math.max(0, s), s1 = Math.min(0.93, s + dash);
      if (s1 <= s0) continue;
      g.lineStyle(4, a.color, a.alpha);
      this.path(a, s0, s1, 4);
    }
    const tip = curve(a.from, a.to, 0.97), back = curve(a.from, a.to, 0.88);
    const ang = Math.atan2(tip.y - back.y, tip.x - back.x);
    const p = (d: number, o: number) => ({ x: tip.x + Math.cos(ang + o) * d, y: tip.y + Math.sin(ang + o) * d });
    g.fillStyle(0x1b1530, 0.5 * a.alpha); g.fillTriangle(p(4, 0).x, p(4, 0).y + 2, p(20, 2.6).x, p(20, 2.6).y + 2, p(20, -2.6).x, p(20, -2.6).y + 2);
    g.fillStyle(a.color, a.alpha); g.fillTriangle(tip.x, tip.y, p(18, 2.6).x, p(18, 2.6).y, p(18, -2.6).x, p(18, -2.6).y);
  }

  private path(a: Arrow, t0: number, t1: number, n: number) {
    const g = this.g;
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const q = curve(a.from, a.to, t0 + ((t1 - t0) * i) / n);
      if (i === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y);
    }
    g.strokePath();
  }
}

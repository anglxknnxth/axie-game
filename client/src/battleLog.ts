// Battle log: one short line per event, in a collapsible panel on the right (toggled by the scroll button).
import Phaser from "phaser";
import type { Battle, BattleEvent, Critter } from "@game/engine";
import { STATUS_HELP } from "./statusIcons";
import { BATTLE, CLASS_COLOR, STATUS_LABEL, hex, shade } from "./theme";
import { txt } from "./ui";

const KEEP = 60, SHOW = 13, X = 904, Y = 128, PW = 350, PH = 360;

export class BattleLog {
  private lines: { s: string; color: string; dot?: number }[] = [];
  private panel: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Container;
  private scroll = 0;
  open = false;

  constructor(private scene: Phaser.Scene, private b: () => Battle) {
    const bg = scene.add.graphics();
    bg.fillStyle(BATTLE.panel, 0.9); bg.fillRoundedRect(0, 0, PW, PH, 14);
    bg.lineStyle(2, 0x8fa3c4, 0.5); bg.strokeRoundedRect(0, 0, PW, PH, 14);
    const title = txt(scene, 14, 12, "Battle log", 15, "#ffe27a", { fontStyle: "bold" });
    const hint = txt(scene, PW - 14, 14, "scroll for more", 11, "#8fa3c4").setOrigin(1, 0);
    this.body = scene.add.container(0, 0);
    this.panel = scene.add.container(X, Y, [bg, title, hint, this.body]).setDepth(960).setVisible(false);
    this.panel.setSize(PW, PH).setInteractive(new Phaser.Geom.Rectangle(0, 0, PW, PH), Phaser.Geom.Rectangle.Contains);
    this.panel.on("wheel", (_p: unknown, _dx: number, dy: number) => {
      this.scroll = Phaser.Math.Clamp(this.scroll + Math.sign(dy) * 2, 0, Math.max(0, this.lines.length - SHOW));
      this.render();
    });
  }

  toggle() { this.open = !this.open; this.panel.setVisible(this.open); this.scroll = 0; this.render(); return this.open; }

  /** Adds the line for one event (some events add none). */
  add(e: BattleEvent) {
    const l = this.describe(e);
    if (!l) return;
    this.lines.push(l);
    if (this.lines.length > KEEP) this.lines.shift();
    if (this.open && this.scroll === 0) this.render();
  }

  private who(id: string): Critter { return this.b().critters.find((c) => c.id === id)!; }
  private name(id: string) { const c = this.who(id); return `${c.def.name}${c.team === 1 && !/^AI\b/.test(c.def.name) ? " (AI)" : ""}`; }
  private card(id: string) { return this.b().cards.get(id)?.name ?? id; }
  private tone(id: string) { return this.who(id).team === 0 ? "#cfe6ff" : "#ffd0e0"; }

  private describe(e: BattleEvent): { s: string; color: string; dot?: number } | null {
    const dot = (id: string) => CLASS_COLOR[this.who(id).def.bodyClass];
    switch (e.t) {
      case "roundStart": return { s: `── Round ${e.round} ──`, color: "#ffe27a" };
      case "act": return { s: `${this.name(e.critter)} plays ${this.card(e.card)}`, color: this.tone(e.critter), dot: dot(e.critter) };
      case "hit": {
        const parts = [e.damage ? `${e.damage} HP` : "", e.shieldDamage ? `${Math.round(e.shieldDamage)} shield` : ""].filter(Boolean).join(" + ") || "0";
        return { s: `  → ${this.name(e.target)}: ${parts}${e.crit ? "  CRIT" : ""}`, color: e.crit ? "#ffd84a" : "#ffffff" };
      }
      case "target": {
        const why: Record<string, string> = { closest: "closest", aroma: "has Aroma", stench: "closer one has Stench", injured: "card: lowest HP", fastest: "card: fastest", furthest: "card: furthest", skipClosest: "card: skips the closest", skipLastStand: "card: skips Last Stand", lowestShield: "card: lowest shield", idle: "card: played no cards" };
        return { s: `  aims at ${this.name(e.target)} (${why[e.reason] ?? `card: ${e.reason} first`})`, color: e.reason === "closest" ? "#9fb4d4" : "#ffe27a" };
      }
      case "miss": return { s: `  ${this.name(e.critter)} ${e.reason === "fear" ? "is scared: card missed" : e.reason === "stun" ? "is stunned: card missed" : "has no target left"}`, color: "#d8c8ff" };
      case "heal": return { s: `  ${this.name(e.critter)} heals ${e.amount}`, color: "#9dffb0" };
      case "poison": return { s: `  ${this.name(e.critter)} takes ${e.amount} poison`, color: "#e0a8ff" };
      case "selfDamage": return { s: `  ${this.name(e.critter)} loses ${e.amount} HP`, color: "#ffb0a0" };
      case "reflect": return { s: `  ${this.name(e.target)} takes ${e.damage} reflected`, color: "#ffb0a0" };
      case "shield": return { s: `${this.name(e.critter)} shield ${e.total}`, color: "#a8d4ff", dot: dot(e.critter) };
      case "status": {
        if (e.used) return { s: `  ${this.name(e.critter)} used ${STATUS_LABEL[e.id]} (${e.stacks} left)`, color: "#c8c8e0" };
        if (e.removed) return { s: `  ${this.name(e.critter)} lost ${STATUS_LABEL[e.id]}`, color: "#c8c8e0" };
        return { s: `  ${this.name(e.critter)} gets ${STATUS_LABEL[e.id]}${e.stacks > 1 ? ` x${e.stacks}` : ""}: ${STATUS_HELP[e.id]}`, color: "#ffe9a8" };
      }
      case "cleanse": return { s: `  ${this.name(e.critter)} is cleansed`, color: "#ffffff" };
      case "disable": return { s: `  ${this.name(e.critter)}: ${e.what} disabled next round`, color: "#ff9f9f" };
      case "energy": return { s: `${e.team === 0 ? "You" : "AI"}: ${e.delta > 0 ? "+" : ""}${e.delta} energy (${e.reason})`, color: "#ffc477" };
      case "lastStand": return { s: `${this.name(e.critter)} LAST STAND (${e.ticks})`, color: "#ff7a7a", dot: dot(e.critter) };
      case "death": return { s: `${this.name(e.critter)} is defeated`, color: "#ff7a7a", dot: dot(e.critter) };
      case "bloodMoon": return { s: `Blood Moon: everyone -${e.damage}`, color: "#ff5a5a" };
      case "win": return { s: e.team === null ? "Draw" : e.team === 0 ? "You win!" : "AI wins", color: "#ffe27a" };
      default: return null;
    }
  }

  private render() {
    this.body.removeAll(true);
    if (!this.open) return;
    const end = this.lines.length - this.scroll, start = Math.max(0, end - SHOW);
    let y = 40;
    for (const l of this.lines.slice(start, end)) {
      if (l.dot !== undefined) {
        const g = this.scene.add.graphics();
        g.fillStyle(shade(l.dot, -0.4)); g.fillCircle(19, y + 9, 6); g.fillStyle(l.dot); g.fillCircle(19, y + 9, 4.5);
        this.body.add(g);
      }
      const t = txt(this.scene, 30, y, l.s, 12.5, l.color, { wordWrap: { width: PW - 44 } });
      this.body.add(t);
      y += Math.max(20, t.height + 4);
      if (y > PH - 16) break;
    }
    void hex;
  }
}

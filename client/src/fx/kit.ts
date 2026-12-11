// Card animation engine: plays the recipe from cardFx.ts with Kenney CC0 particles (public/fx/particles),
// generated shapes (shapes.ts), Phaser preFX glow and the rex shockwave camera pipeline.
import Phaser from "phaser";
import type { Card, Part, StatusId } from "@game/engine";
import type { Arena } from "../arena";
import { PART_CENTER } from "../critterArt";
import type { Lighting } from "../lighting";
import { foley } from "../foley";
import { panOf, play } from "../sfx";
import { CLASS_COLOR, shade } from "../theme";
import { txt } from "../ui";
import { FX, type Fx, type Impact, type Move, type Shot, type Trail, type Windup } from "./cardFx";
import { makeShapes } from "./shapes";

/** Cards that never attack the enemy: support cards and 0-attack cards (the engine skips their hit). */
export const selfCast = (card: Card) => card.range === "support" || card.attack === 0;

export const PARTICLES = [
  "ring", "ringSoft", "glow", "dirt", "fire", "flame", "flare", "light", "magic", "magicStar", "burst", "muzzle", "scorch",
  "scratch", "slash", "arcSlash", "smoke", "puff", "smokeRing", "bolt", "sparkWeb", "beam", "star", "twinkle", "starBurst",
  "heart", "pentaStar", "trace", "twirl", "swirl", "shards",
];

/** Queue the particle textures (call from a scene's preload). */
export function preloadFx(scene: Phaser.Scene) {
  for (const n of PARTICLES) if (!scene.textures.exists(`p:${n}`)) scene.load.image(`p:${n}`, `${import.meta.env.BASE_URL}fx/particles/${n}.png`);
}

/** Anything the kit can animate: a battle View or a preview dummy. */
export type Actor = {
  root: Phaser.GameObjects.Container;
  art: { root: Phaser.GameObjects.Container; imgs?: Phaser.GameObjects.Image[] };
  x: number;
  y: number;
  c: { team: number };
};

type Ctx = { a: Actor; d: Actor; col: number; crit: boolean };
type Pt = { x: number; y: number };
/** The bits of rexShockwavePipeline we use (its d.ts only types game objects for remove). */
type Shockwave = {
  add(cam: Phaser.Cameras.Scene2D.Camera, cfg: object): { waveRadius: number };
  remove(cam: Phaser.Cameras.Scene2D.Camera): void;
};
type Burst = {
  n?: number; tint?: number | number[]; speed?: [number, number]; angle?: [number, number]; scale?: [number, number];
  alpha?: [number, number]; life?: number; grav?: number; add?: boolean; rot?: boolean; spread?: number; depth?: number;
};
type Pop = { from?: number; to?: number; dur?: number; tint?: number; add?: boolean; rot?: number; rotTo?: number; alpha?: number; delay?: number; dy?: number; dx?: number; depth?: number };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const GREENS = [0x7cd94a, 0x5fbf3a, 0xb6e86a];
const PINKS = [0xffa8d8, 0xffd1e8, 0xff7fb8];

/** Optional links to the battle stage: lights and floor decals. */
export type KitHooks = {
  light?: Lighting;
  decal?: Arena["decal"];
};

export function fxOf(card: Card): Fx {
  return FX[card.id] ?? { color: CLASS_COLOR[card.class] };
}

export class FxKit {
  constructor(private s: Phaser.Scene, private speed: () => number = () => 1, private hooks: KitHooks = {}) {
    makeShapes(s);
    if (!s.textures.exists("dot")) {
      const g = s.make.graphics({}, false);
      g.fillStyle(0xffffff); g.fillCircle(8, 8, 8); g.generateTexture("dot", 16, 16); g.destroy();
    }
  }

  /* ---------- timing ---------- */

  private t(ms: number) { return ms / this.speed(); }
  wait(ms: number) { return new Promise<void>((r) => this.s.time.delayedCall(this.t(ms), () => r())); }
  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig) {
    return new Promise<void>((r) => this.s.tweens.add({
      ...cfg, duration: this.t(Number(cfg.duration) || 200), delay: this.t(Number(cfg.delay) || 0), onComplete: () => r(), onStop: () => r(),
    }));
  }
  private tex(key: string) { return this.s.textures.exists(key) ? key : "dot"; }
  private facing(a: Actor) { return a.c.team === 0 ? 1 : -1; }
  private webgl() { return this.s.game.renderer.type === Phaser.WEBGL; }
  /** Resting scale of a critter art (set by the scene; facing sign in x). */
  private base(art: Phaser.GameObjects.Container) {
    return { x: (art.getData("sx") as number | undefined) ?? art.scaleX, y: (art.getData("sy") as number | undefined) ?? art.scaleY };
  }
  /** Squash (kx > 1, ky < 1) or stretch, then spring back to rest. */
  squash(art: Phaser.GameObjects.Container, kx: number, ky: number, ms = 90) {
    const b = this.base(art), id = ((art.getData("sq") as number | undefined) ?? 0) + 1;
    art.setData("sq", id);
    for (const tw of this.s.tweens.getTweensOf(art)) {
      if ((tw.data as unknown as { key: string }[]).some((d) => d.key === "scaleX" || d.key === "scaleY")) tw.stop();
    }
    return this.tween({ targets: art, scaleX: b.x * kx, scaleY: b.y * ky, duration: ms, ease: "Quad.out" })
      .then(() => (art.getData("sq") === id ? this.tween({ targets: art, scaleX: b.x, scaleY: b.y, duration: ms * 1.8, ease: "Back.out" }) : undefined));
  }
  /** Light burst (needs the scene lights). */
  private glow(x: number, y: number, color: number, radius = 220, intensity = 2.2, ms = 320) {
    this.hooks.light?.flash(x, y, color, radius, intensity, this.t(ms));
  }

  /* ---------- low-level helpers ---------- */

  /** Idle emitters by texture, reused instead of making a new one per burst. */
  private pool = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter[]>();
  private emitter(key: string) {
    const list = this.pool.get(key) ?? [];
    this.pool.set(key, list);
    const free = list.find((e) => e.active && e.getAliveParticleCount() === 0 && !e.getData("busy"));
    if (free) return free;
    const e = this.s.add.particles(0, 0, key, { emitting: false });
    list.push(e);
    return e;
  }

  /** One-shot particle explosion. */
  burst(key: string, x: number, y: number, o: Burst = {}) {
    const life = this.t(o.life ?? 600);
    const sp = o.spread ?? 0;
    const e = this.emitter(this.tex(key));
    e.setConfig({
      emitting: false,
      x: sp ? { min: -sp, max: sp } : 0,
      y: sp ? { min: -sp, max: sp } : 0,
      speed: { min: o.speed?.[0] ?? 80, max: o.speed?.[1] ?? 240 },
      angle: { min: o.angle?.[0] ?? 0, max: o.angle?.[1] ?? 360 },
      scale: { start: o.scale?.[0] ?? 0.5, end: o.scale?.[1] ?? 0 },
      alpha: { start: o.alpha?.[0] ?? 1, end: o.alpha?.[1] ?? 0 },
      rotate: o.rot ? { min: 0, max: 360 } : 0,
      lifespan: life,
      gravityY: o.grav ?? 0,
      tint: o.tint ?? 0xffffff,
      blendMode: o.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL,
    } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig);
    e.setDepth(o.depth ?? 830).setData("busy", true);
    e.explode(o.n ?? 12, x, y);
    // free again once its particles are gone (config changes would restyle live particles)
    this.s.time.delayedCall(life + 50, () => e.setData("busy", false));
  }

  /** A single sprite that grows and fades. */
  pop(key: string, x: number, y: number, o: Pop = {}) {
    const img = this.s.add.image(x, y, this.tex(key)).setScale(o.from ?? 0.3).setAlpha(o.alpha ?? 1).setAngle(o.rot ?? 0).setDepth(o.depth ?? 832);
    if (o.tint !== undefined) img.setTint(o.tint);
    if (o.add) img.setBlendMode(Phaser.BlendModes.ADD);
    if (o.delay) img.setVisible(false);
    this.s.tweens.add({
      targets: img, scale: o.to ?? 0.8, alpha: 0, angle: o.rotTo ?? o.rot ?? 0, y: y + (o.dy ?? 0), x: x + (o.dx ?? 0),
      delay: this.t(o.delay ?? 0), duration: this.t(o.dur ?? 350), ease: "Quad.out",
      onStart: () => img.setVisible(true), onComplete: () => img.destroy(),
    });
    return img;
  }

  /** Fly an image from p to q in an arc; resolves on arrival. */
  private fly(key: string, p: Pt, q: Pt, o: { dur?: number; lift?: number; tint?: number; scale?: number; add?: boolean; delay?: number; spin?: number } = {}) {
    const img = this.s.add.image(p.x, p.y, this.tex(key)).setScale(o.scale ?? 1).setDepth(840).setVisible(!o.delay);
    if (o.tint !== undefined) img.setTint(o.tint);
    if (o.add) img.setBlendMode(Phaser.BlendModes.ADD);
    const midY = Math.min(p.y, q.y) - (o.lift ?? 60);
    return new Promise<void>((r) => this.s.tweens.addCounter({
      from: 0, to: 1, delay: this.t(o.delay ?? 0), duration: this.t(o.dur ?? 420), ease: "Sine.inOut",
      onStart: () => img.setVisible(true),
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        img.x = p.x + (q.x - p.x) * t;
        img.y = (1 - t) * (1 - t) * p.y + 2 * (1 - t) * t * midY + t * t * q.y;
        if (o.spin) img.angle = o.spin * t;
      },
      onComplete: () => { img.destroy(); r(); },
    }));
  }

  /** World point of a body part (projectile origin). */
  anchor(a: Actor, part: Part): Pt {
    const f = this.facing(a);
    let [px, py] = PART_CENTER[part];
    return { x: a.root.x + px * 1.04 * f, y: a.root.y + py * 1.04 };
  }
  private mid(a: Actor): Pt { return { x: a.root.x, y: a.root.y - 6 }; }
  private ground(a: Actor) { return a.root.y + 48; }

  /** Camera ripple (rex shockwave pipeline, WebGL only). */
  shockwave(x: number, y: number, r = 220) {
    if (!this.webgl()) return;
    const plug = this.s.plugins.get("rexShockwavePipeline") as unknown as Shockwave | null;
    if (!plug) return;
    const cam = this.s.cameras.main;
    plug.remove(cam);
    const p = plug.add(cam, { center: { x, y }, waveRadius: 0, waveWidth: 26, powBaseScale: 0.9, powExponent: 0.12 });
    this.s.tweens.add({ targets: p, waveRadius: r, duration: this.t(520), ease: "Quad.out", onComplete: () => plug.remove(cam) });
  }

  /** Particle trail that follows an object until stopped. */
  private trail(obj: { x: number; y: number }, kind: Trail, col: number, dy = -10) {
    const T: Record<Trail, [string, Phaser.Types.GameObjects.Particles.ParticleEmitterConfig]> = {
      spark: ["p:twinkle", { tint: [0xffffff, col], blendMode: "ADD", scale: { start: 0.55, end: 0 }, lifespan: 320, frequency: 18 }],
      fire: ["p:flame", { tint: [0xffe066, 0xff9a30, 0xff4d2e], blendMode: "ADD", scale: { start: 0.32, end: 0 }, lifespan: 320, frequency: 16, speed: 25 }],
      smoke: ["p:smoke", { tint: 0xdddddd, scale: { start: 0.18, end: 0.5 }, alpha: { start: 0.6, end: 0 }, lifespan: 520, frequency: 28 }],
      dust: ["p:dirt", { tint: 0xd8c8a0, scale: { start: 0.2, end: 0.06 }, alpha: { start: 0.7, end: 0 }, lifespan: 420, frequency: 30, gravityY: 120 }],
      leaf: ["s:leaf", { tint: GREENS, scale: { start: 0.8, end: 0.4 }, rotate: { min: 0, max: 360 }, lifespan: 600, frequency: 45, gravityY: 80, speed: 30 }],
      water: ["s:drop", { tint: [0x5fc8ff, 0xbfefff], scale: { start: 0.8, end: 0.2 }, lifespan: 420, frequency: 22, gravityY: 300, speed: 60 }],
      poison: ["s:bubble", { tint: [0x8de04a, 0xb85cff], scale: { start: 0.5, end: 0.1 }, lifespan: 420, frequency: 40, speed: 20 }],
      dark: ["p:smoke", { tint: 0x2b1840, scale: { start: 0.16, end: 0.45 }, alpha: { start: 0.8, end: 0 }, lifespan: 420, frequency: 24 }],
      gold: ["p:star", { tint: [0xffd84a, 0xffffff], blendMode: "ADD", scale: { start: 0.35, end: 0 }, lifespan: 360, frequency: 22 }],
      candy: ["s:chip", { tint: [0xff8fc8, 0xffd84a, 0x7fd8ff, 0xffffff], rotate: { min: 0, max: 360 }, scale: { start: 1, end: 0.3 }, lifespan: 460, frequency: 28, gravityY: 200, speed: 40 }],
      spore: ["p:glow", { tint: 0xffe680, blendMode: "ADD", scale: { start: 0.14, end: 0 }, lifespan: 520, frequency: 26, speed: 20 }],
      swirl: ["p:swirl", { tint: 0xa060ff, blendMode: "ADD", scale: { start: 0.28, end: 0.1 }, alpha: { start: 0.7, end: 0 }, rotate: { min: 0, max: 360 }, lifespan: 420, frequency: 55 }],
    };
    const [key, cfg] = T[kind];
    const e = this.s.add.particles(0, 0, this.tex(key), {
      ...cfg, lifespan: this.t(Number(cfg.lifespan)), follow: obj, followOffset: { x: 0, y: dy },
    } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(815);
    return { stop: () => { e.stop(); this.s.time.delayedCall(this.t(Number(cfg.lifespan)) + 100, () => e.destroy()); } };
  }

  /* ---------- public: attacks ---------- */

  /** Windup, travel and impact for one hit. Returns true if the attacker left its spot (call home()). */
  async attack(a: Actor, d: Actor, card: Card, crit: boolean): Promise<boolean> {
    const fx = fxOf(card), col = fx.color;
    const pa = panOf(a.root.x), pd = panOf(d.root.x);
    foley.windup(fx.windup, pa);
    // face the target: lean up or down toward its lane during the windup
    const lean = Phaser.Math.Clamp((d.y - a.y) / 9, -11, 11) * this.facing(a);
    if (lean) void this.tween({ targets: a.art.root, angle: lean, duration: 140, ease: "Sine.out" });
    if (fx.windup) await this.windup(fx.windup, a, d, col, card.part);
    else if (lean) await this.wait(120);
    if (lean) void this.tween({ targets: a.art.root, angle: 0, duration: 160, ease: "Sine.inOut" });
    let moved = false;
    if (card.range === "ranged") {
      const shot = fx.shot ?? { tex: "p:glow", path: "arc", size: 0.4, tint: col, trail: "spark" };
      const path = shot.path ?? "arc";
      foley.flight(shot, pa, pd, this.t(shot.dur ?? (path === "float" ? 600 : path === "high" ? 460 : path === "ground" ? 420 : 360)));
      await this.shoot(a, d, card.part, shot, col);
    } else {
      const m = fx.move ?? "leap";
      foley.move(m, pa, pd, this.t(m === "charge" || m === "dash" ? 260 : m === "sneak" ? 400 : 340));
      await this.move(m, a, d, fx.trail, col); moved = true;
    }
    for (const k of (fx.hit ?? ["burst"]).slice(0, 2)) foley.impact(k, pd, crit);
    const ctx: Ctx = { a, d, col, crit };
    for (const k of fx.hit ?? ["burst"]) this.impact(k, ctx);
    for (const k of fx.self ?? []) this.impact(k, { a: d, d: a, col, crit: false });
    if (crit) { this.shockwave(d.root.x, d.root.y - 6, 260); this.impact("flash", ctx); }
    const m = this.mid(d);
    this.glow(m.x, m.y, shade(col, 0.45), crit ? 300 : 230, crit ? 3 : 2.1, crit ? 420 : 300);
    if (fx.sfx) play(fx.sfx, 0.55);
    return moved;
  }

  /** Walk back home after a melee move. */
  async home(a: Actor) {
    await this.wait(120);
    a.art.root.setAngle(0);
    void this.tween({ targets: a.art.root, y: -36, duration: 160, ease: "Quad.out", yoyo: true });
    await this.tween({ targets: a.root, x: a.x, y: a.y, alpha: 1, duration: 320, ease: "Sine.inOut" });
    a.root.setDepth(a.y);
    void this.squash(a.art.root, 1.1, 0.88, 80);
  }

  /** Card that never hits (support, or 0 attack): it plays on the caster and nobody gets attacked. */
  async support(a: Actor, card: Card) {
    const fx = fxOf(card);
    // windups that stay on the caster (not the ones aimed at a target or that hide the caster)
    const pa = panOf(a.root.x);
    if (fx.windup && fx.windup !== "aim" && fx.windup !== "fade" && fx.windup !== "leafCover") { foley.windup(fx.windup, pa); await this.windup(fx.windup, a, a, fx.color, card.part); }
    const self = fx.support?.self ?? ["sparkle", "buffRing"];
    foley.impact(self[0]!, pa, false);
    for (const k of self) this.impact(k, { a, d: a, col: fx.color, crit: false });
    if (fx.sfx) play(fx.sfx, 0.45);
    await this.wait(380);
  }

  /** Support card that heals someone else: toss its shape to the ally. */
  async toss(a: Actor, d: Actor, card: Card) {
    const fx = fxOf(card);
    const key = fx.support?.ally ?? "p:glow";
    await this.fly(key, this.mid(a), this.mid(d), { dur: 480, lift: 90, scale: key.startsWith("p:") ? 0.4 : 1.4, spin: key === "s:cake" ? 0 : 360, add: key.startsWith("p:") });
    this.impact("sparkle", { a, d, col: fx.color, crit: false });
  }

  /* ---------- windups ---------- */

  private async windup(w: Windup, a: Actor, d: Actor, col: number, part: Part) {
    const f = this.facing(a), o = this.anchor(a, part), art = a.art.root;
    switch (w) {
      case "flap": {
        const b = this.anchor(a, "back");
        this.burst("s:feather", b.x, b.y, { n: 6, tint: [0xffffff, col], speed: [40, 130], scale: [0.6, 0.2], rot: true, grav: 140, life: 520 });
        play("flap", 0.35);
        await this.tween({ targets: art, scaleY: this.base(art).y * 0.86, duration: 80, yoyo: true, repeat: 1 });
        break;
      }
      case "crouch": await this.squash(art, 1.14, 0.76, 170); break;
      case "rear": await this.tween({ targets: art, angle: -14 * f, duration: 150, yoyo: true, ease: "Quad.out" }); break;
      case "hop": await this.tween({ targets: art, y: -22, duration: 110, yoyo: true, repeat: 1, ease: "Quad.out" }); break;
      case "spin": await this.tween({ targets: art, angle: 360 * f, duration: 320 }); art.setAngle(0); break;
      case "fade": await this.tween({ targets: a.root, alpha: 0.3, duration: 200 }); break;
      case "glow":
        this.pop("p:light", o.x, o.y, { from: 0.15, to: 0.7, tint: col, add: true, dur: 460 });
        this.glow(o.x, o.y, shade(col, 0.4), 180, 1.8, 520);
        this.burst("p:twinkle", o.x, o.y, { n: 8, tint: [0xffffff, col], add: true, speed: [20, 70], scale: [0.6, 0], spread: 24, life: 500 });
        play("magic", 0.3);
        await this.wait(280);
        break;
      case "howl": {
        const m = this.anchor(a, "mouth");
        for (let i = 0; i < 3; i++) this.pop("p:ring", m.x + i * 14 * f, m.y, { from: 0.08, to: 0.45, tint: col, add: true, dur: 420, delay: i * 90 });
        await this.tween({ targets: art, angle: -12 * f, duration: 160, yoyo: true });
        break;
      }
      case "aim": {
        const c = this.mid(d);
        this.pop("p:magicStar", c.x, c.y, { from: 1.1, to: 0.4, tint: 0xff4d4d, add: true, dur: 420, rot: 0, rotTo: 90 });
        await this.wait(320);
        break;
      }
      case "leafCover":
        this.burst("s:leaf", a.root.x, a.root.y - 10, { n: 16, tint: GREENS, speed: [60, 180], rot: true, grav: 90, scale: [1, 0.5], life: 800, spread: 20 });
        await this.tween({ targets: a.root, alpha: 0.25, duration: 220 });
        break;
      case "shadow":
        this.pop("p:smoke", a.root.x, a.root.y - 40, { from: 0.5, to: 1.5, tint: 0x1b1030, alpha: 0.85, dur: 650 });
        await this.wait(300);
        break;
      case "eye":
        this.pop("s:eye", a.root.x, a.root.y - 80, { from: 0.4, to: 2.4, dur: 560 });
        play("debuff", 0.3);
        await this.wait(320);
        break;
    }
  }

  /* ---------- melee movement ---------- */

  private async move(m: Move, a: Actor, d: Actor, trail: Trail | undefined, col: number) {
    const side = a.c.team === 0 ? -1 : 1, f = this.facing(a);
    const tx = d.x + side * 78, ty = d.y, art = a.art.root;
    a.root.setDepth(800);
    const tr = trail ? this.trail(a.root, trail, col) : null;
    const lunge = () => { void this.squash(art, 1.16, 0.88, 90); return this.tween({ targets: a.root, x: tx - side * 22, duration: 90, ease: "Quad.in", yoyo: true }); };
    const land = () => this.squash(art, 1.14, 0.84, 70);
    if (m === "leap" || m === "spin" || m === "jab" || m === "hop" || m === "pounce" || m === "flip") await this.squash(art, 1.1, 0.86, 70);
    switch (m) {
      case "leap":
      case "spin":
      case "jab":
        void this.tween({ targets: art, y: -46, duration: 170, ease: "Quad.out", yoyo: true });
        void this.squash(art, 0.9, 1.12, 150);
        await this.tween({ targets: a.root, x: tx, y: ty, duration: 340, ease: "Sine.inOut" });
        await land();
        if (m === "spin") { play("cloth", 0.3); await this.tween({ targets: art, angle: 360 * f, duration: 260 }); art.setAngle(0); }
        if (m === "jab") { await lunge(); await this.wait(40); }
        await lunge();
        break;
      case "charge":
        this.burst("p:dirt", a.root.x, this.ground(a), { n: 6, tint: 0xd8c8a0, angle: [180, 360], speed: [40, 120], scale: [0.2, 0.05], grav: 200, life: 420 });
        void this.tween({ targets: art, angle: 8 * f, duration: 120, yoyo: true, hold: 120 });
        await this.tween({ targets: a.root, x: tx, y: ty, duration: 260, ease: "Quad.in" });
        await lunge();
        break;
      case "pounce":
        void this.tween({ targets: art, y: -30, duration: 110, ease: "Quad.out", yoyo: true });
        await this.tween({ targets: a.root, x: tx, y: ty, duration: 220, ease: "Quad.out" });
        await lunge();
        break;
      case "flip":
        void this.tween({ targets: art, y: -70, duration: 200, ease: "Quad.out", yoyo: true });
        void this.tween({ targets: art, angle: 360 * f, duration: 400 });
        await this.tween({ targets: a.root, x: tx, y: ty, duration: 400, ease: "Sine.inOut" });
        art.setAngle(0);
        await lunge();
        break;
      case "hop":
        void this.tween({ targets: art, y: -150, duration: 230, ease: "Quad.out", yoyo: true });
        await this.tween({ targets: a.root, x: tx, y: ty, duration: 460, ease: "Sine.inOut" });
        void land();
        this.burst("p:dirt", a.root.x, this.ground(a), { n: 6, tint: 0xd8c8a0, angle: [180, 360], speed: [40, 120], scale: [0.2, 0.05], grav: 200, life: 420 });
        await lunge();
        break;
      case "roll":
        void this.tween({ targets: art, angle: 720 * f, duration: 380 });
        await this.tween({ targets: a.root, x: tx, y: ty, duration: 380, ease: "Quad.in" });
        art.setAngle(0);
        await lunge();
        break;
      case "dive":
        play("cloth", 0.3);
        await this.tween({ targets: a.root, y: -140, x: (a.root.x + tx) / 2, duration: 240, ease: "Quad.in" });
        a.root.setPosition(tx + side * 10, -140);
        await this.tween({ targets: a.root, x: tx, y: ty, duration: 200, ease: "Quad.in" });
        void land();
        this.burst("p:dirt", tx, this.ground(d), { n: 10, tint: 0xd8c8a0, angle: [180, 360], speed: [80, 200], scale: [0.25, 0.05], grav: 300, life: 500 });
        break;
      case "dash": {
        const bx = d.x - side * 78;
        play("draw", 0.35);
        await this.tween({ targets: a.root, x: bx, y: ty, duration: 240, ease: "Quad.in" });
        break;
      }
      case "burrow": {
        const al = art.alpha;
        this.burst("p:dirt", a.root.x, this.ground(a), { n: 12, tint: [0x8a5a2a, 0x6b4423], angle: [200, 340], speed: [100, 240], grav: 500, scale: [0.3, 0.1], life: 600 });
        await this.tween({ targets: art, y: 40, alpha: 0, duration: 200, ease: "Quad.in" });
        a.root.setPosition(tx, ty);
        await this.wait(120);
        this.burst("p:dirt", tx, this.ground(d), { n: 14, tint: [0x8a5a2a, 0x6b4423], angle: [200, 340], speed: [120, 280], grav: 500, scale: [0.3, 0.1], life: 600 });
        await this.tween({ targets: art, y: 0, alpha: al, duration: 180, ease: "Back.out" });
        break;
      }
      case "sneak":
        await this.tween({ targets: a.root, alpha: 0.15, duration: 160 });
        a.root.setPosition(tx, ty);
        await this.tween({ targets: a.root, alpha: 1, duration: 120 });
        await lunge();
        break;
    }
    tr?.stop();
  }

  /* ---------- projectiles ---------- */

  private async shoot(a: Actor, d: Actor, part: Part, shot: Shot, col: number) {
    const side = a.c.team === 0 ? -1 : 1;
    void this.tween({ targets: a.root, x: a.x + side * 14, duration: 90, yoyo: true });
    const o = this.anchor(a, part), e = this.mid(d);
    const n = shot.n ?? 1, gap = shot.gap ?? 80;
    if (shot.path !== "beam") play("draw", 0.25);
    const all: Promise<void>[] = [];
    for (let i = 0; i < n; i++) all.push(this.wait(i * gap).then(() => this.flyShot(a, d, o, e, shot, col, i < n - 1)));
    await Promise.all(all);
  }

  private flyShot(a: Actor, d: Actor, o: Pt, e: Pt, shot: Shot, col: number, small: boolean): Promise<void> {
    const path = shot.path ?? "arc";
    const glowy = shot.tex.startsWith("p:");
    const ang = Math.atan2(e.y - o.y, e.x - o.x);

    if (path === "beam") {
      const dist = Phaser.Math.Distance.Between(o.x, o.y, e.x, e.y);
      const b = this.s.add.image(o.x, o.y, this.tex(shot.tex)).setOrigin(0, 0.5).setRotation(ang).setDepth(820)
        .setTint(shot.tint ?? col).setBlendMode(Phaser.BlendModes.ADD);
      b.setDisplaySize(dist, 70);
      this.pop("p:flare", o.x, o.y, { from: 0.3, to: 0.8, tint: col, add: true, dur: 300 });
      this.glow(o.x, o.y, shade(col, 0.4), 200, 2, 300);
      this.glow((o.x + e.x) / 2, (o.y + e.y) / 2, shade(col, 0.4), 260, 1.6, 360);
      this.s.tweens.add({ targets: b, scaleY: 0, alpha: 0, duration: this.t(320), delay: this.t(80), onComplete: () => b.destroy() });
      play("zap", 0.35);
      return this.wait(140);
    }

    const img = this.s.add.image(o.x, o.y, this.tex(shot.tex)).setScale(shot.size ?? 1).setDepth(820);
    if (shot.tint !== undefined) img.setTint(shot.tint);
    else if (glowy) img.setTint(col);
    if (glowy) img.setBlendMode(Phaser.BlendModes.ADD);
    else if (this.webgl()) img.preFX?.addGlow(col, 3, 0, false, 0.1, 8);
    const tr = shot.trail === null ? null : this.trail(img, shot.trail ?? "spark", col, 0);
    const lamp = small ? null : this.hooks.light?.follow(img, shade(col, 0.35), 170, 1.7);

    const dur = shot.dur ?? (path === "float" ? 600 : path === "high" ? 460 : path === "ground" ? 420 : 360);
    const gy = Math.max(o.y, e.y) + 40;
    const midY = Math.min(o.y, e.y) - (path === "high" ? 170 : 60);
    const px = -Math.sin(ang), py = Math.cos(ang); // perpendicular
    const pos = (t: number): Pt => {
      const lx = o.x + (e.x - o.x) * t, ly = o.y + (e.y - o.y) * t;
      switch (path) {
        case "line": return { x: lx, y: ly };
        case "zigzag": { const w = Math.sin(t * Math.PI * 3) * 20 * (1 - t); return { x: lx + px * w, y: ly + py * w }; }
        case "spiral": { const w = 18 * (1 - t); return { x: lx + Math.cos(t * Math.PI * 5) * w, y: ly + Math.sin(t * Math.PI * 5) * w }; }
        case "float": return { x: lx, y: ly - Math.sin(t * Math.PI) * 50 + Math.sin(t * Math.PI * 4) * 8 };
        case "ground": return { x: o.x + (e.x - o.x) * t, y: t < 0.15 ? o.y + (gy - o.y) * (t / 0.15) : t > 0.85 ? gy + (e.y - gy) * ((t - 0.85) / 0.15) : gy };
        case "wave": return { x: lx, y: ly };
        default: return { x: lx, y: (1 - t) * (1 - t) * o.y + 2 * (1 - t) * t * midY + t * t * e.y };
      }
    };
    if (path === "wave") { img.setRotation(ang + Math.PI / 2).setScale(0.22).setAlpha(0.95); }
    const spin = shot.spin;
    let prev = pos(0);
    return new Promise<void>((r) => this.s.tweens.addCounter({
      from: 0, to: 1, duration: this.t(dur), ease: path === "float" ? "Sine.inOut" : "Sine.in",
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0, p = pos(t);
        img.setPosition(p.x, p.y);
        if (path === "wave") img.setScale(0.22 + t * 0.4);
        else if (spin !== undefined) img.setAngle(spin * t);
        else if (p.x !== prev.x || p.y !== prev.y) img.setRotation(Math.atan2(p.y - prev.y, p.x - prev.x));
        prev = p;
      },
      onComplete: () => {
        img.destroy(); tr?.stop(); lamp?.stop();
        if (small) this.burst("p:twinkle", e.x, e.y, { n: 5, tint: [0xffffff, col], add: true, speed: [40, 120], scale: [0.5, 0], life: 300 });
        r();
      },
    }));
  }

  /* ---------- impacts ---------- */

  impact(k: Impact, c: Ctx) {
    const { d, col } = c, K = c.crit ? 1.3 : 1;
    const { x, y } = this.mid(d), gy = this.ground(d), f = this.facing(c.a);
    switch (k) {
      case "burst": {
        const g = this.s.add.graphics({ x, y }).setDepth(830);
        g.fillStyle(0xffffff, 0.95); g.fillCircle(0, 0, 18 * K);
        g.lineStyle(5, shade(col, 0.2));
        for (let i = 0; i < 10; i++) { const r = (i / 10) * Math.PI * 2; g.lineBetween(Math.cos(r) * 20, Math.sin(r) * 20, Math.cos(r) * 42 * K, Math.sin(r) * 42 * K); }
        g.setScale(0.3);
        this.s.tweens.add({ targets: g, scale: 1.1 * K, alpha: 0, duration: this.t(320), ease: "Quad.out", onComplete: () => g.destroy() });
        this.burst("p:star", x, y, { n: Math.round(10 * K), tint: [0xffffff, shade(col, 0.3)], add: true, speed: [120, 320], scale: [0.35, 0], grav: 300, life: 480 });
        break;
      }
      case "slash":
        this.pop("p:slash", x, y, { from: 0.25, to: 0.6 * K, rot: rnd(-40, 40), tint: 0xffffff, add: true, dur: 280 });
        this.pop("p:slash", x, y, { from: 0.3, to: 0.7 * K, rot: rnd(-40, 40), tint: col, add: true, dur: 320 });
        break;
      case "xslash":
        this.pop("p:slash", x, y, { from: 0.3, to: 0.7 * K, rot: 45, tint: 0xffffff, add: true, dur: 300 });
        this.pop("p:slash", x, y, { from: 0.3, to: 0.7 * K, rot: -45, tint: col, add: true, dur: 300, delay: 90 });
        break;
      case "arcSlash":
        this.pop("p:arcSlash", x, y - 10, { from: 0.4, to: 0.65 * K, rot: -70 * f, rotTo: 40 * f, tint: col, add: true, dur: 320 });
        this.pop("p:arcSlash", x, y - 10, { from: 0.35, to: 0.55 * K, rot: -60 * f, rotTo: 50 * f, tint: 0xffffff, add: true, dur: 280 });
        break;
      case "claw":
        this.pop("p:scratch", x, y, { from: 0.35, to: 0.5 * K, rot: -25 * f, tint: 0xffffff, add: true, dur: 320 });
        this.pop("p:scratch", x, y, { from: 0.4, to: 0.55 * K, rot: -25 * f, tint: col, add: true, dur: 360 });
        break;
      case "stab": {
        const s = this.s.add.image(x - 30 * f, y, this.tex("p:trace")).setAngle(90).setScale(0.6, 1.6 * K).setTint(col).setBlendMode(Phaser.BlendModes.ADD).setDepth(831);
        this.s.tweens.add({ targets: s, x: x + 20 * f, alpha: 0, duration: this.t(260), ease: "Quad.out", onComplete: () => s.destroy() });
        this.pop("p:flare", x, y, { from: 0.3, to: 0.7 * K, tint: 0xffffff, add: true, dur: 240 });
        break;
      }
      case "whip":
        this.pop("p:arcSlash", x, y, { from: 0.3, to: 0.6 * K, rot: 120 * f, rotTo: 200 * f, tint: col, add: true, dur: 300 });
        this.pop("p:trace", x, y, { from: 0.5, to: 0.9, rot: 60 * f, tint: 0xffffff, add: true, dur: 240 });
        play("slice", 0.25);
        break;
      case "bite": this.jaws(x, y, 0.9 * K, 0); break;
      case "bigBite": this.jaws(x, y, 1.5 * K, 0); this.pop("p:flare", x, y, { from: 0.3, to: 0.9, tint: 0xffffff, add: true, dur: 260, delay: 90 }); break;
      case "bites": for (let i = 0; i < 3; i++) this.jaws(x + rnd(-22, 22), y + rnd(-18, 18), 0.6 * K, i * 110); break;
      case "pinch":
        for (const s of [-1, 1]) {
          const img = this.s.add.image(x + s * 40, y, this.tex("p:arcSlash")).setAngle(s * 90).setScale(0.35).setTint(col).setBlendMode(Phaser.BlendModes.ADD).setDepth(831);
          this.s.tweens.add({ targets: img, x: x + s * 8, duration: this.t(120), ease: "Quad.in", onComplete: () => this.s.tweens.add({ targets: img, alpha: 0, duration: this.t(200), onComplete: () => img.destroy() }) });
        }
        break;
      case "scratchLines":
        for (let i = 0; i < 6; i++) this.pop("p:trace", x + rnd(-40, 40), y + rnd(-30, 30), { from: 0.3, to: 0.5, rot: rnd(-60, 60), tint: col, add: true, dur: 260, delay: i * 50 });
        break;
      case "fire":
        this.burst("p:flame", x, y + 14, { n: Math.round(14 * K), tint: [0xffe066, 0xff9a30, 0xff4d2e], add: true, speed: [30, 120], angle: [235, 305], scale: [0.5, 0], life: 640, grav: -220, spread: 22 });
        this.burst("p:fire", x, y, { n: 4, tint: 0xff8a30, add: true, speed: [10, 40], scale: [0.3, 0.7], alpha: [0.8, 0], life: 500 });
        this.glow(x, y, 0xff8a30, 260, 2.6, 620);
        this.hooks.decal?.(x, gy + 4, "scorch");
        break;
      case "smoke": this.burst("p:smoke", x, y, { n: 8, tint: 0x9a9a9a, scale: [0.2, 0.7], alpha: [0.7, 0], speed: [20, 80], life: 820, grav: -40 }); break;
      case "puff": this.burst("p:puff", x, y, { n: 8, tint: shade(col, 0.4), scale: [0.15, 0.5], alpha: [0.9, 0], speed: [40, 150], life: 620 }); break;
      case "dust": this.burst("p:dirt", x, gy, { n: 10, tint: 0xd8c8a0, angle: [180, 360], speed: [40, 150], scale: [0.25, 0.08], grav: 200, life: 520 }); break;
      case "dirt": this.burst("p:dirt", x, y + 20, { n: 14, tint: [0x8a5a2a, 0x6b4423], angle: [220, 320], speed: [150, 320], grav: 650, scale: [0.3, 0.1], rot: true, life: 720 }); break;
      case "leaves": this.burst("s:leaf", x, y, { n: 14, tint: [...GREENS, col], speed: [80, 260], rot: true, grav: 150, scale: [1, 0.6], life: 900 }); break;
      case "petals": this.burst("s:leaf", x, y, { n: 16, tint: PINKS, speed: [50, 200], rot: true, grav: 60, scale: [0.7, 0.4], life: 1000, spread: 20 }); break;
      case "feathers": this.burst("s:feather", x, y, { n: 10, tint: [0xffffff, col], speed: [60, 200], rot: true, grav: 120, scale: [0.8, 0.5], life: 900 }); break;
      case "hearts": this.burst("p:heart", x, y, { n: 10, tint: [0xff6f91, 0xff9ab5, 0xffc1d3], speed: [60, 200], angle: [200, 340], scale: [0.5, 0.1], life: 760, grav: -60 }); break;
      case "heartSplit": this.heartSplit(x, y, K); break;
      case "stars": this.burst("p:pentaStar", x, y, { n: 12, tint: [0xffd84a, 0xffffff, col], speed: [120, 300], rot: true, scale: [0.5, 0], life: 680, grav: 300 }); break;
      case "sparkle": this.burst("p:twinkle", x, y, { n: 14, tint: [0xffffff, col], add: true, speed: [30, 140], scale: [0.8, 0], life: 720, spread: 30 }); break;
      case "confetti": this.burst("s:chip", x, y - 10, { n: 22, tint: [0xff5d5d, 0xffd84a, 0x5fc8ff, 0x7cd94a, 0xff8fc8], rot: true, speed: [150, 320], angle: [200, 340], grav: 520, scale: [1, 0.6], life: 950 }); break;
      case "bolt":
        this.glow(x, y, 0xfff2a0, 260, 2.8, 260);
        for (let i = 0; i < 2; i++) this.pop("p:bolt", x + rnd(-24, 24), y - 10, { from: 0.5, to: 0.65 * K, rot: rnd(-30, 30), tint: 0xfff6a0, add: true, dur: 230, delay: i * 70 });
        this.pop("p:sparkWeb", x, y, { from: 0.4, to: 0.65 * K, tint: 0xfff6a0, add: true, dur: 280 });
        play("zap", 0.2);
        break;
      case "flash": this.pop("p:light", x, y, { from: 0.2, to: 0.9 * K, tint: 0xffffff, add: true, dur: 280 }); break;
      case "explode":
        this.pop("p:scorch", x, y, { from: 0.3, to: 1.0 * K, tint: 0xffe0a0, add: true, dur: 420 });
        this.impact("fire", c); this.impact("smoke", c);
        this.shockwave(x, y, 240);
        this.glow(x, y, 0xffb060, 340, 3.2, 700);
        break;
      case "pop":
        this.pop("p:ring", x, y, { from: 0.1, to: 0.6, tint: 0xffffff, add: true, dur: 260 });
        this.burst("s:chip", x, y, { n: 14, tint: [col, 0xffffff], rot: true, speed: [150, 300], grav: 320, scale: [1, 0.5], life: 620 });
        play("pop", 0.35);
        break;
      case "rings": for (let i = 0; i < 3; i++) this.pop("p:ring", x, y, { from: 0.1, to: 0.55 + i * 0.12, tint: col, add: true, dur: 440, delay: i * 90 }); break;
      case "frost":
        this.glow(x, y, 0x9fe8ff, 220, 2, 500);
        this.burst("s:flake", x, y, { n: 14, tint: [0xffffff, 0xbfefff, 0x7fd8ff], speed: [60, 200], rot: true, scale: [1, 0.4], life: 820, grav: 60 });
        this.pop("p:star", x, y, { from: 0.3, to: 0.85, tint: 0x9fe8ff, add: true, dur: 420 });
        this.pop("p:glow", x, y, { from: 0.6, to: 1.3, tint: 0x7fd8ff, add: true, alpha: 0.7, dur: 560 });
        play("snow", 0.4);
        break;
      case "wind":
        this.pop("p:twirl", x, y, { from: 0.25, to: 0.65, rot: 0, rotTo: -300 * f, tint: col, add: true, dur: 520 });
        this.burst("p:twinkle", x, y, { n: 6, tint: col, add: true, speed: [60, 160], scale: [0.4, 0], life: 400 });
        break;
      case "swirl": this.pop("p:swirl", x, y, { from: 0.3, to: 0.75, rot: 0, rotTo: 360, tint: col, add: true, dur: 540 }); break;
      case "goo":
        this.pop("s:blob", x, y, { from: 0.8, to: 2.3, tint: col, alpha: 0.9, dur: 520 });
        this.burst("s:blob", x, y, { n: 10, tint: [col, shade(col, 0.3)], speed: [120, 280], scale: [0.9, 0.5], grav: 650, rot: true, life: 720 });
        this.hooks.decal?.(x, gy + 4, "splat", shade(col, -0.2));
        play("drop", 0.25);
        break;
      case "splash":
        this.burst("s:drop", x, y, { n: 18, tint: [0x5fc8ff, 0xbfefff, 0xffffff], speed: [150, 320], angle: [200, 340], grav: 720, scale: [1, 0.5], life: 720 });
        this.pop("p:ringSoft", x, y, { from: 0.1, to: 0.55, tint: 0x9fe8ff, add: true, dur: 380 });
        break;
      case "tears": this.burst("s:drop", x, y - 30, { n: 8, tint: 0x9fe8ff, angle: [60, 120], speed: [30, 90], grav: 520, scale: [0.9, 0.5], life: 700, spread: 20 }); break;
      case "fish": this.burst("s:fish", x, y, { n: 4, tint: [0x7fc8ff, 0xffb347], angle: [220, 320], speed: [200, 330], grav: 720, rot: true, scale: [1, 0.8], life: 820 }); break;
      case "notes": this.burst("s:note", x, y, { n: 6, tint: [col, 0xffffff, 0x9fe8ff], angle: [230, 310], speed: [40, 120], grav: -40, scale: [0.9, 0.4], life: 950 }); break;
      case "sunrays":
        this.glow(x, y, 0xffd070, 300, 2.6, 560);
        this.pop("p:flare", x, y, { from: 0.4, to: 1.4, tint: 0xffb03b, add: true, dur: 520 });
        this.pop("p:light", x, y, { from: 0.3, to: 1.0, tint: 0xffe066, add: true, dur: 460 });
        break;
      case "moon":
        this.pop("p:glow", x, y - 10, { from: 0.5, to: 1.3, tint: 0xfff2b0, add: true, dur: 520 });
        this.pop("p:arcSlash", x, y, { from: 0.4, to: 0.7, rot: -90 * f, rotTo: 0, tint: 0xfff2b0, add: true, dur: 360 });
        break;
      case "chunks": this.burst("s:rock", x, y, { n: 10, tint: [col, shade(col, -0.25), shade(col, 0.25)], speed: [160, 340], angle: [200, 340], grav: 900, rot: true, scale: [0.9, 0.6], life: 820 }); break;
      case "wood": this.burst("s:chip", x, y, { n: 14, tint: [0xb5773a, 0x8b5a2b, 0xd9a46a], speed: [160, 340], angle: [200, 340], grav: 900, rot: true, scale: [1.2, 0.8], life: 820 }); break;
      case "shards": this.burst("s:shard", x, y, { n: 14, tint: [0xffffff, 0xbfefff, col], add: true, speed: [160, 360], rot: true, grav: 400, scale: [1, 0.4], life: 660 }); play("glassLight", 0.25); break;
      case "spikes":
        for (let i = 0; i < 5; i++) {
          const s = this.s.add.image(x - 56 + i * 28, gy + 8, this.tex("s:spike")).setAngle(-90).setScale(0.2).setTint(col).setDepth(829);
          this.s.tweens.add({ targets: s, scale: 1.3 + (i % 2) * 0.4, y: gy - 22, duration: this.t(140), delay: this.t(i * 40), ease: "Back.out",
            onComplete: () => this.s.tweens.add({ targets: s, alpha: 0, duration: this.t(260), delay: this.t(180), onComplete: () => s.destroy() }) });
        }
        break;
      case "spikesOut":
        for (let i = 0; i < 8; i++) {
          const r = (i / 8) * Math.PI * 2;
          const s = this.s.add.image(x, y, this.tex("s:spike")).setRotation(r).setTint(col).setDepth(831);
          this.s.tweens.add({ targets: s, x: x + Math.cos(r) * 70, y: y + Math.sin(r) * 70, alpha: 0, duration: this.t(380), ease: "Quad.out", onComplete: () => s.destroy() });
        }
        break;
      case "web":
        this.pop("p:sparkWeb", x, y, { from: 0.4, to: 0.95, tint: col, add: true, dur: 520 });
        this.pop("p:magic", x, y, { from: 0.3, to: 0.7, tint: col, add: true, alpha: 0.7, dur: 520, rotTo: 60 });
        break;
      case "hex": this.pop("p:magic", x, y, { from: 0.25, to: 0.75, tint: col, add: true, dur: 760, rot: 0, rotTo: 180 }); break;
      case "eyes":
        for (let i = 0; i < 5; i++) { const r = (i / 5) * Math.PI * 2; this.pop("s:eye", x + Math.cos(r) * 58, y - 10 + Math.sin(r) * 36, { from: 0.2, to: 1.1, dur: 640, delay: i * 60 }); }
        break;
      case "skull": this.pop("s:skull", x, y - 50, { from: 0.5, to: 1.6, dur: 820, dy: -30 }); break;
      case "shadow": this.pop("p:smoke", x, y - 40, { from: 0.5, to: 1.4, tint: 0x1b1030, alpha: 0.8, dur: 720 }); break;
      case "stink": this.burst("p:smoke", x, y, { n: 8, tint: [0xc8d64a, 0x9ab83a], alpha: [0.8, 0], scale: [0.2, 0.6], speed: [10, 50], angle: [250, 290], grav: -60, life: 1000, spread: 20 }); break;
      case "poison": this.burst("s:bubble", x, y, { n: 8, tint: [0x8de04a, 0xb85cff], angle: [240, 300], speed: [30, 90], grav: -80, scale: [0.6, 0.2], life: 900, spread: 20 }); break;
      case "spores": this.burst("p:glow", x, y, { n: 16, tint: 0xffe680, add: true, angle: [230, 310], speed: [20, 80], grav: -40, scale: [0.18, 0], life: 1000, spread: 30 }); break;
      case "quake":
        this.hooks.decal?.(x, gy + 4, "crack");
        this.impact("dust", c);
        this.shockwave(x, gy, 200);
        break;
      case "cardRip": {
        const card = this.s.add.image(x, y - 10, this.tex("s:card")).setDepth(842).setScale(1.3);
        this.s.tweens.add({ targets: card, y: y - 100, x: x - 40 * f, angle: 360, alpha: 0, duration: this.t(720), ease: "Quad.out", onComplete: () => card.destroy() });
        play("book", 0.3);
        break;
      }
      case "drain": {
        const to = this.mid(c.a);
        for (let i = 0; i < 8; i++) void this.fly("p:glow", { x: x + rnd(-14, 14), y: y + rnd(-14, 14) }, to, { dur: 420, lift: 40, tint: 0xff3b5c, scale: 0.22, add: true, delay: i * 45 });
        break;
      }
      case "coinBack":
        void this.fly("s:coin", { x, y: y - 30 }, { x: c.a.root.x, y: c.a.root.y - 60 }, { dur: 520, lift: 80, delay: 120 })
          .then(() => { this.burst("p:twinkle", c.a.root.x, c.a.root.y - 60, { n: 8, tint: 0xffd84a, add: true, speed: [40, 120], scale: [0.5, 0], life: 400 }); play("coins", 0.35); });
        break;
      case "coinBreak": {
        const coin = this.s.add.image(x, y - 40, this.tex("s:coin")).setDepth(842).setScale(0.6);
        this.s.tweens.add({ targets: coin, scale: 1.5, y: y - 70, duration: this.t(220), ease: "Back.out", onComplete: () => {
          coin.destroy();
          this.burst("s:shard", x, y - 70, { n: 10, tint: [0xffd84a, 0xd99a00], speed: [100, 240], rot: true, grav: 500, scale: [0.8, 0.3], life: 560 });
          play("glassLight", 0.3);
        } });
        break;
      }
      case "hookDrop": {
        const line = this.s.add.graphics().setDepth(841);
        const hook = this.s.add.image(x, -40, this.tex("s:hook")).setDepth(842).setScale(1.5);
        this.s.tweens.add({
          targets: hook, y: y - 10, duration: this.t(260), ease: "Quad.in",
          onUpdate: () => { line.clear(); line.lineStyle(2, 0xffffff, 0.8); line.lineBetween(x + 8, -40, x + 8, hook.y - 20); },
          onComplete: () => this.s.tweens.add({ targets: [hook, line], alpha: 0, delay: this.t(200), duration: this.t(260), onComplete: () => { hook.destroy(); line.destroy(); } }),
        });
        break;
      }
      case "hookPull": {
        const hook = this.s.add.image(x, y, this.tex("s:hook")).setDepth(842).setScale(1.4).setFlipX(f < 0);
        this.s.tweens.add({ targets: hook, x: x - 60 * f, y: y - 30, angle: -30 * f, alpha: 0, duration: this.t(420), ease: "Quad.in", onComplete: () => hook.destroy() });
        break;
      }
      case "slipper": {
        const s = this.s.add.image(x, y - 220, this.tex("s:slipper")).setDepth(842).setScale(2).setAngle(-30);
        this.s.tweens.add({ targets: s, y: y - 30, angle: 0, duration: this.t(200), ease: "Quad.in", onComplete: () =>
          this.s.tweens.add({ targets: s, alpha: 0, delay: this.t(180), duration: this.t(220), onComplete: () => s.destroy() }) });
        break;
      }
      case "bloom":
        this.pop("p:glow", x, y, { from: 0.5, to: 1.3, tint: col, add: true, dur: 640 });
        for (let i = 0; i < 8; i++) {
          const p = this.s.add.image(x, y - 10, this.tex("s:leaf")).setOrigin(0, 0.5).setAngle(i * 45).setScale(0).setTint(PINKS[i % 3]!).setDepth(831);
          this.s.tweens.add({ targets: p, scale: 1.6, angle: i * 45 + 40, duration: this.t(380), ease: "Back.out", onComplete: () =>
            this.s.tweens.add({ targets: p, alpha: 0, duration: this.t(300), onComplete: () => p.destroy() }) });
        }
        break;
      case "buffRing": this.pop("p:ringSoft", x, gy - 10, { from: 0.3, to: 0.9, tint: 0xffd84a, add: true, dur: 640, dy: -50 }); break;
      case "darkWisp": this.burst("p:smoke", x, y, { n: 10, tint: [0x5b3c88, 0x2b1840], alpha: [0.85, 0], scale: [0.2, 0.55], speed: [30, 90], life: 720 }); break;
      case "redCloud": this.burst("p:smoke", x, y, { n: 10, tint: [0xd92b3a, 0x8a1020], alpha: [0.85, 0], scale: [0.2, 0.6], speed: [30, 100], life: 760 }); break;
    }
  }

  /** Two rows of teeth snapping shut. */
  private jaws(x: number, y: number, s: number, delay: number) {
    const gap = 30 * s;
    const top = this.s.add.image(x, y - gap, this.tex("s:teeth")).setScale(s).setDepth(833).setVisible(false);
    const bot = this.s.add.image(x, y + gap, this.tex("s:teeth")).setScale(s).setFlipY(true).setDepth(833).setVisible(false);
    this.s.tweens.add({
      targets: top, y: y - 6 * s, delay: this.t(delay), duration: this.t(100), ease: "Quad.in", onStart: () => { top.setVisible(true); bot.setVisible(true); },
      onComplete: () => this.s.tweens.add({ targets: [top, bot], alpha: 0, delay: this.t(120), duration: this.t(200), onComplete: () => { top.destroy(); bot.destroy(); } }),
    });
    this.s.tweens.add({ targets: bot, y: y + 6 * s, delay: this.t(delay), duration: this.t(100), ease: "Quad.in" });
  }

  /** The heart from Heartsplit: cracks into two halves that fall apart. */
  private heartSplit(x: number, y: number, K: number) {
    const key = this.tex("p:heart"), w = this.s.textures.get(key).getSourceImage().width, h = this.s.textures.get(key).getSourceImage().height;
    const hy = y - 34, sc = 1.9 * K;
    this.pop("p:flare", x, hy, { from: 0.4, to: 1.3 * K, tint: 0xffffff, add: true, dur: 340 });
    for (const s of [-1, 1]) {
      // white rim behind each half so the heart reads on any body color
      const rim = this.s.add.image(x, hy, key).setTintFill(0xffffff).setScale(sc * 1.15).setDepth(834);
      const half = this.s.add.image(x, hy, key).setTint(0xe8335f).setScale(sc).setDepth(835);
      rim.setCrop(s < 0 ? 0 : w / 2, 0, w / 2, h);
      half.setCrop(s < 0 ? 0 : w / 2, 0, w / 2, h);
      for (const o of [rim, half]) {
        o.setScale(o.scale * 0.5);
        this.s.tweens.add({ targets: o, scale: o.scale * 2, duration: this.t(120), ease: "Back.out" });
        this.s.tweens.add({ targets: o, x: x + s * 46, y: hy + 70, angle: s * 40, alpha: 0, delay: this.t(300), duration: this.t(620), ease: "Quad.in", onComplete: () => o.destroy() });
      }
    }
    play("glassLight", 0.3);
  }

  /* ---------- status overlays ---------- */

  status(x: Actor, id: StatusId) {
    const c: Ctx = { a: x, d: x, col: 0xffffff, crit: false };
    const m = this.mid(x);
    switch (id) {
      case "chill": this.impact("frost", c); break;
      case "poison": this.impact("poison", c); break;
      case "stench": this.impact("stink", c); break;
      case "aroma": this.impact("petals", c); this.burst("p:heart", m.x, m.y, { n: 5, tint: PINKS, angle: [240, 300], speed: [30, 80], scale: [0.4, 0.1], life: 800 }); break;
      case "fragile": this.burst("s:shard", m.x, m.y, { n: 8, tint: [0xffffff, 0xbfefff], add: true, speed: [60, 160], rot: true, scale: [0.8, 0.2], life: 500 }); break;
      case "jinx": this.impact("hex", { ...c, col: 0x9b3cc9 }); break;
      case "healBlock": this.impact("hex", { ...c, col: 0x6b6b6b }); break;
      case "lethal": this.impact("skull", c); break;
      case "fear":
        this.impact("darkWisp", c);
        this.s.tweens.add({ targets: x.art.root, x: 5, duration: this.t(50), yoyo: true, repeat: 5, onComplete: () => x.art.root.setX(0) });
        break;
      case "stun": this.orbit(x, "p:pentaStar", 0xffd84a); break;
      case "sleep":
        for (let i = 0; i < 3; i++) {
          const z = txt(this.s, m.x + 20 + i * 10, m.y - 40, "Z", 16 + i * 5, "#d8e8ff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setOrigin(0.5).setDepth(845).setAlpha(0);
          this.s.tweens.add({ targets: z, alpha: 1, y: z.y - 30, x: z.x + 12, delay: this.t(i * 160), duration: this.t(420), yoyo: true, onComplete: () => z.destroy() });
        }
        break;
      default: {
        const up = id.endsWith("Up");
        const tint = up ? 0x5fe07a : 0xff5a5a;
        // a colored ring on the floor that flares up (green = buff, red = debuff)
        const ring = this.s.add.image(x.root.x, this.ground(x), this.tex("p:ringSoft")).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setScale(0.12, 0.04).setDepth(829);
        this.s.tweens.add({ targets: ring, scaleX: 0.55, scaleY: 0.18, alpha: 0, duration: this.t(560), ease: "Quad.out", onComplete: () => ring.destroy() });
        this.glow(m.x, m.y, tint, 150, 1.4, 360);
        for (let i = 0; i < 3; i++) {
          const ch = this.s.add.image(m.x - 20 + i * 20, m.y + (up ? 10 : -40), this.tex("s:chevron")).setTint(tint).setFlipY(!up).setDepth(845).setAlpha(0);
          this.s.tweens.add({ targets: ch, alpha: 1, y: ch.y + (up ? -40 : 40), delay: this.t(i * 80), duration: this.t(360), yoyo: true, hold: this.t(80), onComplete: () => ch.destroy() });
        }
        play(up ? "buff" : "debuff", 0.25);
      }
    }
  }

  /** Little stars circling the head (Stun). */
  private orbit(x: Actor, key: string, tint: number) {
    const cx = x.root.x, cy = x.root.y - 62;
    const stars = [0, 1, 2].map(() => this.s.add.image(cx, cy, this.tex(key)).setScale(0.35).setTint(tint).setDepth(845));
    this.s.tweens.addCounter({
      from: 0, to: Math.PI * 4, duration: this.t(1100),
      onUpdate: (tw) => { const v = tw.getValue() ?? 0; stars.forEach((s, i) => s.setPosition(cx + Math.cos(v + i * 2.1) * 30, cy + Math.sin(v + i * 2.1) * 8)); },
      onComplete: () => stars.forEach((s) => s.destroy()),
    });
  }

  /* ---------- battle event effects (never move the camera) ---------- */

  /** Tint the critter's art for a moment (battle views only: needs art.imgs). */
  private tintFor(x: Actor, color: number, ms: number) {
    const imgs = x.art.imgs;
    if (!imgs) return;
    for (const i of imgs) if (i.active) i.setTint(color);
    this.s.time.delayedCall(this.t(ms), () => { for (const i of imgs) if (i.active) i.clearTint(); });
  }

  /** Light ring flat on the floor under a critter that spreads out and fades. */
  private floorRing(x: Actor, tint: number, to = 0.6, ms = 560, delay = 0) {
    const r = this.s.add.image(x.root.x, this.ground(x), this.tex("p:ringSoft")).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setScale(0.1, 0.035).setDepth(829).setAlpha(0);
    this.s.tweens.add({ targets: r, scaleX: to, scaleY: to * 0.32, alpha: { from: 1, to: 0 }, delay: this.t(delay), duration: this.t(ms), ease: "Quad.out", onComplete: () => r.destroy() });
  }

  /**
   * An energy gem in screen space (drawn over the HUD). With a destination it flies there in an arc with a sparkle trail;
   * without one (energy destroyed) it cracks into shards where it is.
   */
  async gem(p: Pt, q: Pt | null, kind: "gain" | "lose") {
    const col = kind === "gain" ? 0xffc533 : 0xff5a4a, D = 1650;
    this.pop("p:glow", p.x, p.y, { from: 0.2, to: 0.9, tint: col, add: true, dur: 320, depth: D });
    if (!q) {
      this.pop("s:gem", p.x, p.y, { from: 1.3, to: 1.9, tint: col, dur: 280, depth: D + 1 });
      this.burst("s:shard", p.x, p.y, { n: 12, tint: [col, 0xffffff], speed: [90, 230], rot: true, grav: 420, scale: [0.9, 0.3], life: 620, depth: D });
      play("glass", 0.35);
      await this.wait(300);
      return;
    }
    const img = this.s.add.image(p.x, p.y, this.tex("s:gem")).setTint(col).setDepth(D + 1).setScale(0.4);
    const trail = this.s.add.particles(0, 0, this.tex("p:twinkle"), {
      follow: img, lifespan: this.t(380), frequency: 22, scale: { start: 0.35, end: 0 }, speed: 20, tint: [col, 0xffffff], blendMode: "ADD",
    } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(D);
    const midY = Math.min(p.y, q.y) - 110;
    play("magic", 0.22, 1.5);
    await new Promise<void>((r) => this.s.tweens.addCounter({
      from: 0, to: 1, duration: this.t(560), ease: "Sine.inOut",
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        img.x = p.x + (q.x - p.x) * t;
        img.y = (1 - t) * (1 - t) * p.y + 2 * (1 - t) * t * midY + t * t * q.y;
        img.setScale(0.5 + Math.sin(t * Math.PI) * 0.8 + 0.4 * t).setAngle(t * 360);
      },
      onComplete: () => r(),
    }));
    img.destroy(); trail.stop(); this.s.time.delayedCall(500, () => trail.destroy());
    this.pop("p:ringSoft", q.x, q.y, { from: 0.05, to: 0.4, tint: col, add: true, dur: 380, depth: D });
    this.burst("p:twinkle", q.x, q.y, { n: 14, tint: [col, 0xffffff], add: true, speed: [60, 180], scale: [0.5, 0], life: 600, depth: D });
    play(kind === "gain" ? "coins" : "debuff", 0.4);
  }

  /** Stunned, the card fizzles: it wobbles, goes grey and stars circle its head. */
  dazed(x: Actor) {
    this.orbit(x, "p:pentaStar", 0xffd84a);
    this.tintFor(x, 0xd4d4e0, 700);
    const art = x.art.root;
    this.s.tweens.add({ targets: art, angle: { from: -9, to: 9 }, duration: this.t(120), yoyo: true, repeat: 2, ease: "Sine.inOut", onComplete: () => art.setAngle(0) });
    this.burst("p:puff", x.root.x, x.root.y - 52, { n: 5, tint: 0xfff2b0, speed: [20, 60], scale: [0.25, 0.05], life: 500 });
    play("zap", 0.25, 0.7);
  }

  /** Feared, the card fizzles: it flinches back, shivers and sweats under a dark wisp. */
  scared(x: Actor) {
    this.impact("darkWisp", { a: x, d: x, col: 0x6a4a9a, crit: false });
    const art = x.art.root, back = -this.facing(x) * 14;
    this.s.tweens.add({ targets: art, x: back, duration: this.t(120), ease: "Quad.out", onComplete: () =>
      this.s.tweens.add({ targets: art, x: back + 4, duration: this.t(40), yoyo: true, repeat: 5, onComplete: () =>
        this.s.tweens.add({ targets: art, x: 0, duration: this.t(220), ease: "Sine.inOut" }) }) });
    void this.squash(art, 0.9, 1.08, 100);
    this.tintFor(x, 0xdcd0f4, 600);
    this.burst("s:drop", x.root.x + this.facing(x) * 18, x.root.y - 50, { n: 4, tint: 0x9fd8ff, angle: [200, 340], speed: [60, 130], grav: 520, rot: true, scale: [0.7, 0.4], life: 600 });
    play("debuff", 0.25, 1.2);
  }

  /** Nothing left to hit: a "?" pops over its head and a little dust puff. */
  fizzle(x: Actor) {
    const hy = x.root.y - 72;
    const q = txt(this.s, x.root.x, hy, "?", 34, "#ffffff", { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 6 }).setOrigin(0.5).setDepth(845).setScale(0.2);
    this.s.tweens.add({ targets: q, scale: 1, angle: { from: -20, to: 8 }, duration: this.t(220), ease: "Back.out", onComplete: () =>
      this.s.tweens.add({ targets: q, y: hy - 24, alpha: 0, delay: this.t(300), duration: this.t(380), onComplete: () => q.destroy() }) });
    this.burst("p:puff", x.root.x, this.ground(x) - 6, { n: 5, tint: 0xe0d6c0, speed: [20, 70], angle: [190, 350], scale: [0.3, 0.05], life: 500 });
  }

  /** Shield up: a blue bubble swells around the critter and glints. */
  shieldUp(x: Actor) {
    const m = this.mid(x);
    const dome = this.s.add.image(m.x, m.y + 4, this.tex("p:ringSoft")).setTint(0x5ab8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.12).setDepth(844);
    this.s.tweens.add({ targets: dome, scale: 0.62, alpha: 0, duration: this.t(520), ease: "Quad.out", onComplete: () => dome.destroy() });
    const fill = this.s.add.image(m.x, m.y + 4, this.tex("p:glow")).setTint(0x7cc4ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.6).setAlpha(0).setDepth(843);
    this.s.tweens.add({ targets: fill, alpha: 0.5, scale: 1.2, duration: this.t(160), yoyo: true, hold: this.t(120), onComplete: () => fill.destroy() });
    this.burst("p:twinkle", m.x, m.y, { n: 8, tint: [0xbfe6ff, 0xffffff], add: true, speed: [40, 110], scale: [0.4, 0], life: 520, spread: 30 });
  }

  /** Healed: a green ring spreads on the floor, "+" signs float up and a soft glow. */
  healed(x: Actor) {
    this.floorRing(x, 0x7dff9a, 0.65, 620);
    this.floorRing(x, 0xd8ffe0, 0.45, 520, 120);
    for (let i = 0; i < 5; i++) {
      const px = x.root.x + rnd(-38, 38), py = x.root.y + rnd(-10, 30);
      const p = this.s.add.image(px, py, this.tex("s:plus")).setTint(i % 2 ? 0x7dff9a : 0xd8ffe0).setScale(0).setDepth(846);
      this.s.tweens.add({ targets: p, scale: rnd(0.6, 1), duration: this.t(160), delay: this.t(i * 70), ease: "Back.out" });
      this.s.tweens.add({ targets: p, y: py - rnd(50, 80), alpha: 0, delay: this.t(i * 70 + 160), duration: this.t(560), ease: "Sine.in", onComplete: () => p.destroy() });
    }
    this.tintFor(x, 0xd8ffe0, 220);
  }

  /** Lifesteal: a red-green orb drains from the one hit back into the attacker. */
  async drain(from: Actor, to: Actor) {
    const p = this.mid(from), q = this.mid(to);
    this.burst("p:twinkle", p.x, p.y, { n: 6, tint: 0xff6b8a, add: true, speed: [30, 90], scale: [0.4, 0], life: 400 });
    await this.fly("p:glow", p, q, { dur: 420, lift: 50, tint: 0xff7a9a, scale: 0.35, add: true });
    this.burst("p:twinkle", q.x, q.y, { n: 10, tint: [0x7dff9a, 0xffffff], add: true, speed: [40, 120], scale: [0.45, 0], life: 500 });
  }

  /** Cleansed: a bright ring sweeps up the body and the debuff chips fly off. */
  cleansed(x: Actor) {
    const ring = this.s.add.image(x.root.x, this.ground(x), this.tex("p:ringSoft")).setTint(0xcff4ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.42, 0.13).setDepth(846);
    this.s.tweens.add({ targets: ring, y: x.root.y - 70, alpha: 0, scaleX: 0.3, duration: this.t(520), ease: "Sine.out", onComplete: () => ring.destroy() });
    const m = this.mid(x);
    this.burst("p:twinkle", m.x, m.y, { n: 14, tint: [0xffffff, 0xbfefff], add: true, speed: [60, 170], scale: [0.5, 0], life: 600, spread: 20 });
    this.burst("s:chip", m.x, m.y - 20, { n: 8, tint: [0x9b3cc9, 0xff5a5a, 0x6b6b6b], speed: [120, 260], angle: [200, 340], grav: 600, rot: true, scale: [1, 0.6], life: 650 });
    this.glow(m.x, m.y, 0xcff4ff, 180, 1.8, 400);
    play("magic", 0.3, 1.2);
  }

  /** A part (or melee/ranged attacks) locked for a while: a red padlock snaps shut on it. */
  disabled(x: Actor, what: string) {
    const isPart = what === "horn" || what === "mouth" || what === "back" || what === "tail";
    const at = isPart ? this.anchor(x, what as Part) : this.mid(x);
    const lock = this.s.add.image(at.x, at.y - 18, this.tex("s:lock")).setTint(0xff5a5a).setScale(0).setDepth(846);
    this.s.tweens.add({ targets: lock, scale: 1.4, y: at.y, duration: this.t(200), ease: "Back.out", onComplete: () => {
      this.pop("p:ringSoft", at.x, at.y, { from: 0.05, to: 0.3, tint: 0xff5a5a, add: true, dur: 300 });
      this.s.tweens.add({ targets: lock, alpha: 0, scale: 0.8, delay: this.t(520), duration: this.t(300), onComplete: () => lock.destroy() });
    } });
    play("metal", 0.3, 1.4);
  }

  /** Poison ticks: purple bubbles rise and the body flickers sickly. */
  poisonTick(x: Actor) {
    const m = this.mid(x);
    this.burst("dot", m.x, m.y + 10, { n: 7, tint: [0xa04de0, 0xc77dff, 0x7cd94a], speed: [20, 60], angle: [250, 290], grav: -160, scale: [0.6, 0.15], life: 620, spread: 26 });
    this.tintFor(x, 0xd6a8ff, 160);
  }

  /** Hurt itself (recoil cards): a red puff and a wince. */
  selfHurt(x: Actor) {
    const m = this.mid(x);
    this.burst("p:puff", m.x, m.y, { n: 6, tint: [0xff5a5a, 0xffb0a0], speed: [40, 110], scale: [0.3, 0.05], life: 460 });
    void this.squash(x.art.root, 1.1, 0.88, 80);
    this.tintFor(x, 0xff9a9a, 200);
  }

  /** Damage reflected: thorns fly from the one that was hit back into the attacker. */
  async thorns(from: Actor, to: Actor) {
    const p = this.mid(from), q = this.mid(to);
    const ang = Phaser.Math.RadToDeg(Math.atan2(q.y - p.y, q.x - p.x));
    const flights = [0, 1, 2].map((i) => {
      const s = this.s.add.image(p.x, p.y + (i - 1) * 12, this.tex("s:spike")).setTint(0xe8d8a8).setAngle(ang).setDepth(840).setVisible(false);
      return this.tween({ targets: s, x: q.x, y: q.y + (i - 1) * 6, delay: i * 50, duration: 220, ease: "Quad.in", onStart: () => s.setVisible(true) }).then(() => s.destroy());
    });
    play("slice", 0.3, 1.3);
    await Promise.all(flights);
    this.burst("s:shard", q.x, q.y, { n: 6, tint: 0xe8d8a8, speed: [60, 150], rot: true, scale: [0.7, 0.2], life: 400 });
  }

  /** A status wears off: a soft puff in its color. */
  wearOff(x: Actor, good: boolean) {
    const m = this.mid(x);
    this.burst("p:smoke", m.x, m.y - 10, { n: 5, tint: good ? 0xc8ffd4 : 0xe0d0f0, alpha: [0.6, 0], scale: [0.15, 0.4], speed: [15, 45], grav: -40, life: 600 });
  }

  /** A small glint at a point (a status stack spent, a chip). */
  glint(px: number, py: number, tint = 0xffffff) {
    this.pop("p:twinkle", px, py, { from: 0.2, to: 0.7, tint, add: true, dur: 280, rot: 0, rotTo: 90 });
  }
}

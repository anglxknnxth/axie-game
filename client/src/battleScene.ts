// Battle screen in the style of Classic: turn-order strip on top, HP plates over the critters,
// hand grouped per critter at the bottom, energy orb bottom-left, End Turn on the right.
import Phaser from "phaser";
import {
  aiPlan, checkPlan, createBattle, isDisabled, resolveRound, sortByTurn, startRound, RULES,
  type Battle, type BattleEvent, type Card, type CardInstance, type Critter, type Difficulty, type Plan, type StatusId, type TeamDef,
} from "@game/engine";
import data from "../../data/cards.json";
import { buildArena, type Arena } from "./arena";
import { artKey, artUrl } from "./cardArt";
import { CARD_H, CARD_W, cardBack, cardTexture, drawCard, miniCard } from "./cardView";
import { drawCritter, idle, type CritterArt, type Look } from "./critterArt";
import { FxKit, preloadFx } from "./fx/kit";
import { Lighting } from "./lighting";
import { Post } from "./post";
import { hiFx, hiFxPref, setHiFxPref } from "./quality";
import { Stage } from "./stage";
import { makeStatusIcons, statusKind } from "./statusIcons";
import { isMusicOn, isMuted, loadSamples, panOf, sfx, startAmbience, startMusic, stopAmbience, stopMusic, toggleMusic, toggleMute } from "./sfx";
import { BATTLE, CLASS_COLOR, CLASS_LABEL, STATUS_LABEL, hex, shade } from "./theme";
import { classBadge, txt } from "./ui";

const cards = data.cards as Card[];
const W = 1280, H = 720, PLAN_SECONDS = 45;
const HAND_Y = 606; // hand card center
const GOOD: StatusId[] = ["attackUp", "moraleUp", "speedUp"];
const ALLY = BATTLE.ally, FOE = BATTLE.foe;

type CardTilt = { aim: (lx: number, ly: number) => void; destroy: () => void };

export type BattleInit = { team: TeamDef; foe: TeamDef; difficulty: Difficulty; seed: number; onExit: () => void };

type View = {
  c: Critter;
  look: Look;
  root: Phaser.GameObjects.Container;
  art: CritterArt;
  bar: Phaser.GameObjects.Graphics;
  hpText: Phaser.GameObjects.Text;
  shieldBadge: Phaser.GameObjects.Container;
  shieldText: Phaser.GameObjects.Text;
  chips: Phaser.GameObjects.Container;
  ls: Phaser.GameObjects.Text;
  aura: Phaser.GameObjects.Ellipse;
  ring: Phaser.GameObjects.Ellipse;
  shadow: Phaser.GameObjects.Image;
  hpView: { main: number; ghost: number; num: number }; // what the HP plate shows right now (animated)
  nums: number; // damage numbers shown recently (stacking)
  numAt: number;
  x: number;
  y: number;
  hp: number;
  shield: number;
  statuses: Partial<Record<StatusId, number>>;
};

type Hud = {
  round: Phaser.GameObjects.Text;
  order: Phaser.GameObjects.Container;
  deck: Phaser.GameObjects.Text;
  discard: Phaser.GameObjects.Text;
  energy: Phaser.GameObjects.Text;
  energyMax: Phaser.GameObjects.Text;
  timer: Phaser.GameObjects.Text;
  end: Phaser.GameObjects.Container;
  foe: Phaser.GameObjects.Text;
  info: Phaser.GameObjects.Text;
  infoBg: Phaser.GameObjects.Graphics;
  menu: Phaser.GameObjects.Container;
};

export class BattleScene extends Phaser.Scene {
  private init0!: BattleInit;
  b!: Battle;
  private views = new Map<string, View>();
  private handObjs: Phaser.GameObjects.GameObject[] = [];
  private plan: Plan = {};
  private foePlan: Plan = {}; // chosen at the start of each round, shown face down
  private used = new Map<string, number>(); // cards already played this round, per critter
  planning = false;
  current: BattleEvent | null = null; // event being animated (debug/tests)
  private speed = 1;
  private timeLeft = PLAN_SECONDS;
  private hud!: Hud;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private fx!: FxKit;
  private lastAct: { view: View; card: Card } | null = null; // for support cards that heal an ally
  private stage!: Stage;
  private light!: Lighting;
  private post!: Post;
  private arena!: Arena;
  private orb!: { g: Phaser.GameObjects.Graphics; level: number; t: number };
  private energyShown = -1;

  constructor() { super("battle"); }

  /** Contact shadows shrink and fade while a critter is in the air. */
  update(_t: number, dt: number) {
    if (this.orb) {
      const o = this.orb, g = o.g;
      o.t += dt / 1000;
      const top = 633 - o.level * 70;
      g.clear();
      g.fillStyle(BATTLE.energy.liquid); g.fillRect(20, top, 84, 80);
      g.fillStyle(BATTLE.energy.surface);
      g.beginPath(); g.moveTo(20, 640);
      for (let x = 20; x <= 104; x += 4) g.lineTo(x, top + Math.sin(x * 0.12 + o.t * 3) * 2.4 + Math.sin(x * 0.05 - o.t * 2) * 1.6);
      g.lineTo(104, 640); g.closePath(); g.fillPath();
      g.fillStyle(0xffe2a0, 0.8); g.fillRect(20, top + 2, 84, 2);
    }
    for (const v of this.views.values()) {
      const lift = Math.max(0, -v.art.root.y);
      const k = 1 - Math.min(0.55, lift / 160);
      v.shadow.setDisplaySize(104 * k, 30 * k).setAlpha((v.c.alive ? 1 : 0.4) * (0.35 + 0.65 * k));
    }
  }

  init(d: BattleInit) { this.init0 = d; this.views.clear(); this.handObjs = []; this.plan = {}; }

  /** Personal card art (client/public/localArt), if present. */
  preload() {
    this.load.on("loaderror", () => { /* no local art: the drawn card face is used */ });
    preloadFx(this);
    for (const t of [this.init0.team, this.init0.foe]) for (const c of t.critters) for (const id of Object.values(c.cards)) {
      const card = cards.find((x) => x.id === id)!;
      if (!this.textures.exists(artKey(card))) this.load.image(artKey(card), artUrl(card));
    }
  }

  create() {
    if (!this.textures.exists("dot")) {
      const g = this.make.graphics({}, false);
      g.fillStyle(0xffffff); g.fillCircle(8, 8, 8); g.generateTexture("dot", 16, 16); g.destroy();
    }
    this.sparks = this.add.particles(0, 0, "dot", {
      speed: { min: 80, max: 260 }, scale: { start: 0.7, end: 0 }, lifespan: 500, gravityY: 300, emitting: false,
    }).setDepth(25);
    this.stage = new Stage(this);
    this.light = new Lighting(this);
    this.post = new Post(this, this.cameras.main, hiFx(this));
    makeStatusIcons(this);
    this.fx = new FxKit(this, () => this.speed, {
      light: this.light,
      decal: (x, y, k, t) => this.arena.decal(x, y, k, t),
    });
    void loadSamples();
    startMusic(); startAmbience();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { stopMusic(); stopAmbience(); });
    const spots: { x: number; y: number }[] = [];
    for (const team of [0, 1]) for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) spots.push(this.spotXY(team, row, col));
    this.arena = buildArena(this, spots, this.light.on, hiFx(this));
    this.b = createBattle([this.init0.team, this.init0.foe], cards, this.init0.seed);
    for (const c of this.b.critters) this.views.set(c.id, this.makeView(c));
    this.makeHud();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tick() });
    this.startTurn();
  }

  /* ---------- arena ---------- */

  private spotXY(team: number, row: number, col: number) {
    const dir = team === 0 ? -1 : 1;
    return { x: W / 2 + dir * (110 + col * 120 + (row === 1 ? 34 : 0)), y: 262 + row * 92 };
  }
  private spot(c: Critter) { return this.spotXY(c.team, c.def.row, c.def.col); }

  private lookOf(c: Critter): Look {
    const card = (id: string) => this.b.cards.get(id)!;
    return {
      body: c.def.bodyClass, eyes: c.def.eyes.class, ears: c.def.ears.class, eyesName: c.def.eyes.name, earsName: c.def.ears.name,
      parts: {
        horn: { cls: card(c.def.cards.horn).class, name: card(c.def.cards.horn).partName },
        mouth: { cls: card(c.def.cards.mouth).class, name: card(c.def.cards.mouth).partName },
        back: { cls: card(c.def.cards.back).class, name: card(c.def.cards.back).partName },
        tail: { cls: card(c.def.cards.tail).class, name: card(c.def.cards.tail).partName },
      },
    };
  }

  /** Small critter portrait (for the order strip and hand groups). */
  private portrait(v: View, scale = 0.3) {
    const a = drawCritter(this, v.look, v.c.team === 0 ? 1 : -1, scale > 0.36 ? 1 : 0.75);
    a.root.setScale(scale * (v.c.team === 0 ? 1 : -1), scale);
    if (!v.c.alive) a.root.setAlpha(0.4);
    return a.root;
  }

  private makeView(c: Critter): View {
    const { x, y } = this.spot(c);
    const look = this.lookOf(c);
    const ring = this.add.ellipse(0, 42, 112, 30, 0xffe27a, 0).setStrokeStyle(4, 0xffe27a, 0);
    const aura = this.add.ellipse(0, 0, 130, 110, 0xff3b3b, 0);
    const shadow = this.add.image(0, 40, "softShadow").setDisplaySize(104, 30);
    const art = drawCritter(this, look, c.team === 0 ? 1 : -1);
    art.root.setScale(0.85 * (c.team === 0 ? 1 : -1), 0.85);
    art.root.setData("sx", art.root.scaleX).setData("sy", art.root.scaleY);
    this.light.apply(art.imgs);
    idle(this, art);

    // HP plate: class icon, HP number, bar
    const plate = this.add.graphics();
    plate.fillStyle(0x1b2433, 0.55); plate.fillRoundedRect(-62, -86, 124, 24, 12);
    const badge = classBadge(this, c.def.bodyClass, 10).setPosition(-50, -74);
    const hpText = txt(this, -36, -74, "", 14, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setOrigin(0, 0.5);
    const bar = this.add.graphics();

    // shield badge (left of the body)
    const sg = this.add.graphics();
    sg.fillStyle(0x1f4fa8); sg.fillPoints([{ x: -17, y: -16 }, { x: 17, y: -16 }, { x: 17, y: 2 }, { x: 0, y: 18 }, { x: -17, y: 2 }], true);
    sg.fillStyle(0x3d8bff); sg.fillPoints([{ x: -14, y: -13 }, { x: 14, y: -13 }, { x: 14, y: 1 }, { x: 0, y: 14 }, { x: -14, y: 1 }], true);
    const shieldText = txt(this, 0, -1, "", 13, "#ffffff", { fontStyle: "bold", stroke: "#1f4fa8", strokeThickness: 3 }).setOrigin(0.5);
    const shieldBadge = this.add.container(c.team === 0 ? -46 : 46, 6, [sg, shieldText]).setVisible(false);

    const chips = this.add.container(c.team === 0 ? 50 : -50, -42);
    const ls = txt(this, 0, -104, "", 13, "#ff5a5a", { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 4 }).setOrigin(0.5);
    const root = this.add.container(x, y, [ring, aura, shadow, art.root, plate, badge, hpText, bar, shieldBadge, chips, ls]);
    root.setDepth(y);
    root.setSize(110, 120).setInteractive({ useHandCursor: false });
    root.on("pointerover", () => this.showInfo(c));
    root.on("pointerout", () => this.showInfo(null));
    const pct = Math.max(0, c.hp) / c.maxHp;
    const v: View = { c, look, root, art, bar, hpText, shieldBadge, shieldText, chips, ls, aura, ring, shadow, hpView: { main: pct, ghost: pct, num: c.hp }, nums: 0, numAt: 0, x, y, hp: c.hp, shield: c.shield, statuses: {} };
    this.syncView(v);
    return v;
  }

  /* ---------- HUD ---------- */

  private makeHud() {
    // wooden sign (top left)
    const sign = this.add.graphics().setDepth(900);
    sign.fillStyle(0x4a2a12); sign.fillPoints([{ x: 0, y: 14 }, { x: 268, y: 10 }, { x: 284, y: 40 }, { x: 270, y: 80 }, { x: 0, y: 84 }], true);
    sign.fillStyle(0xa0673a); sign.fillPoints([{ x: 0, y: 19 }, { x: 263, y: 15 }, { x: 277, y: 40 }, { x: 265, y: 75 }, { x: 0, y: 79 }], true);
    sign.lineStyle(2, 0x7a4a24, 0.7);
    for (const y of [32, 50, 66]) sign.lineBetween(8, y, 250, y + 2);
    txt(this, 18, 47, `You  |  vs AI`, 22, "#ffffff", { fontStyle: "bold", stroke: "#4a2a12", strokeThickness: 5 }).setOrigin(0, 0.5).setDepth(901);
    const foe = txt(this, 18, 96, "", 12, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setDepth(901);

    // order strip
    const strip = this.add.graphics().setDepth(900);
    strip.fillStyle(0x1b2433, 0.45); strip.fillRoundedRect(292, 18, 800, 68, 12);
    const round = txt(this, 312, 52, "", 20, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setOrigin(0, 0.5).setDepth(901);
    const order = this.add.container(0, 0).setDepth(901);

    // deck + settings (top right)
    const deckG = this.add.graphics().setDepth(900);
    for (const [dx, a] of [[-6, -0.2], [4, 0.12]] as const) {
      deckG.fillStyle(0x5a2b0e); deckG.fillRoundedRect(1170 + dx - 15, 22, 30, 40, 5);
      deckG.fillStyle(0xa4683a); deckG.fillRoundedRect(1170 + dx - 13, 24, 26, 36, 4);
      void a;
    }
    deckG.lineStyle(2, 0xf0c27a); deckG.strokeCircle(1174, 42, 7);
    const deck = txt(this, 1186, 66, "", 18, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setOrigin(0.5).setDepth(901);
    const gear = this.add.graphics();
    gear.fillStyle(0xe8e8e8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; gear.fillCircle(Math.cos(a) * 18, Math.sin(a) * 18, 6); }
    gear.fillCircle(0, 0, 18); gear.fillStyle(0x5b6473); gear.fillCircle(0, 0, 7);
    const gearBtn = this.add.container(1244, 44, [gear]).setSize(48, 48).setDepth(901).setInteractive({ useHandCursor: true });

    // options menu (opens from the gear)
    const menuBg = this.add.graphics();
    menuBg.fillStyle(0x1b2433, 0.92); menuBg.fillRoundedRect(-150, 0, 160, 274, 14);
    const menu = this.add.container(1256, 74, [menuBg]).setDepth(950).setVisible(false);
    const opt = (i: number, label: string, fn: (t: Phaser.GameObjects.Text) => void) => menu.add(this.button(-70, 26 + i * 44, label, fn, 136, 36, true));
    opt(0, "Speed 1x", (b) => { this.speed = this.speed === 1 ? 2 : 1; b.setText(`Speed ${this.speed}x`); });
    opt(1, isMuted() ? "Sound off" : "Sound on", (b) => b.setText(toggleMute() ? "Sound off" : "Sound on"));
    opt(3, "Full screen", () => this.scale.toggleFullscreen());
    opt(2, isMusicOn() ? "Music on" : "Music off", (b) => b.setText(toggleMusic() ? "Music on" : "Music off"));
    opt(4, `Effects: ${hiFxPref() ? "High" : "Low"}`, (b) => { setHiFxPref(!hiFxPref()); b.setText(`Effects: ${hiFxPref() ? "High" : "Low"}`); this.flash("Effects change from the next battle"); });
    opt(5, "Quit", () => { if (this.scale.isFullscreen) this.scale.stopFullscreen(); this.init0.onExit(); });
    gearBtn.on("pointerdown", () => { sfx.click(); menu.setVisible(!menu.visible); });

    // energy orb (bottom left) + discard pile
    // glass orb with a sloshing liquid level (energy left / max)
    const orb = this.add.graphics().setDepth(900);
    orb.fillStyle(0x7a3a06); orb.fillCircle(62, 600, 40);
    orb.fillStyle(0x4a2004); orb.fillCircle(62, 598, 35);
    const liquid = this.add.graphics().setDepth(900);
    const maskG = this.make.graphics({}, false); maskG.fillStyle(0xffffff); maskG.fillCircle(62, 598, 35);
    liquid.setMask(maskG.createGeometryMask());
    const glass = this.add.graphics().setDepth(900);
    glass.lineStyle(3, 0xffe2a8); glass.strokeCircle(62, 598, 35);
    glass.fillStyle(0xffffff, 0.28); glass.fillEllipse(50, 580, 30, 14);
    glass.lineStyle(3, 0xffffff, 0.9); glass.lineBetween(56, 612, 70, 584);
    this.orb = { g: liquid, level: 0, t: 0 };
    const energy = txt(this, 50, 588, "", 26, "#ffffff", { fontStyle: "bold", stroke: "#7a3a06", strokeThickness: 5 }).setOrigin(0.5).setDepth(901);
    const energyMax = txt(this, 76, 612, `${RULES.maxEnergy}`, 16, "#ffffff", { fontStyle: "bold", stroke: "#7a3a06", strokeThickness: 4 }).setOrigin(0.5).setDepth(901);
    const pile = this.add.graphics().setDepth(900);
    pile.fillStyle(0x5a2b0e); pile.fillRoundedRect(24, 664, 30, 40, 5); pile.fillStyle(0x8a5a32); pile.fillRoundedRect(26, 666, 26, 36, 4);
    const discard = txt(this, 66, 690, "", 18, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setOrigin(0, 0.5).setDepth(901);

    // End Turn
    const end = this.endButton(1186, 522);
    const timer = txt(this, 1186, 486, "", 14, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setOrigin(0.5).setDepth(901);

    // hover info (left, under the sign)
    const infoBg = this.add.graphics().setDepth(905);
    const info = txt(this, 22, 124, "", 12.5, "#ffffff").setLineSpacing(3).setDepth(906);
    this.hud = { round, order, deck, discard, energy, energyMax, timer, end, foe, info, infoBg, menu };
  }

  private endButton(x: number, y: number) {
    const w = 188, h = 54;
    const bg = this.add.graphics();
    const paint = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(0x9a4a00); bg.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 12);
      bg.fillGradientStyle(hover ? 0xffd35a : 0xffc533, hover ? 0xffd35a : 0xffc533, 0xff9410, 0xff9410, 1); bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
      bg.lineStyle(3, 0xffe9a0); bg.strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 10);
      // crossed swords
      bg.lineStyle(4, 0xffffff);
      bg.lineBetween(-w / 2 + 22, -10, -w / 2 + 44, 12); bg.lineBetween(-w / 2 + 44, -10, -w / 2 + 22, 12);
      bg.lineStyle(3, 0xffffff); bg.lineBetween(-w / 2 + 20, 4, -w / 2 + 28, 12); bg.lineBetween(-w / 2 + 46, 4, -w / 2 + 38, 12);
    };
    paint(false);
    const t = txt(this, 16, 0, "End Turn", 24, "#ffffff", { fontStyle: "bold", stroke: "#b0560a", strokeThickness: 5 }).setOrigin(0.5);
    const c = this.add.container(x, y, [bg, t]).setSize(w, h).setDepth(901).setInteractive({ useHandCursor: true });
    c.on("pointerdown", () => { sfx.click(); void this.endTurn(); });
    c.on("pointerover", () => paint(true));
    c.on("pointerout", () => paint(false));
    return c;
  }

  private button(x: number, y: number, label: string, onClick: (t: Phaser.GameObjects.Text) => void, w: number, h: number, small = false) {
    const bg = this.add.graphics();
    const paint = (hover: boolean) => {
      bg.clear();
      if (small) {
        bg.fillStyle(hover ? 0x3d4a63 : 0x2c364a); bg.fillRoundedRect(-w / 2, -h / 2, w, h, 9);
        bg.lineStyle(1.5, 0x8fa3c4, 0.6); bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 9);
      } else {
        bg.fillStyle(0x9a4a00); bg.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 14);
        bg.fillGradientStyle(hover ? 0xffd35a : 0xffc533, hover ? 0xffd35a : 0xffc533, 0xff9410, 0xff9410, 1);
        bg.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
        bg.lineStyle(3, 0xffe9a0); bg.strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 12);
      }
    };
    paint(false);
    const t = txt(this, 0, 0, label, small ? 14 : 22, "#ffffff", { fontStyle: "bold", ...(small ? {} : { stroke: "#b0560a", strokeThickness: 5 }) }).setOrigin(0.5);
    const c = this.add.container(x, y, [bg, t]).setSize(w, h).setInteractive({ useHandCursor: true });
    c.on("pointerdown", () => { sfx.click(); onClick(t); });
    c.on("pointerover", () => paint(true));
    c.on("pointerout", () => paint(false));
    return c;
  }

  private showInfo(c: Critter | null) {
    const { info, infoBg } = this.hud;
    infoBg.clear();
    if (!c) { info.setText(""); return; }
    const st = Object.entries(c.statuses).map(([k, s]) => `${STATUS_LABEL[k as StatusId]}${s!.stacks > 1 ? ` x${s!.stacks}` : ""}${s!.rounds !== null ? ` (${s!.rounds}r)` : ""}`).join(", ");
    info.setText([
      `${c.def.name} · ${CLASS_LABEL[c.def.bodyClass]}${c.team === 1 ? " (AI)" : ""}`,
      `HP ${Math.max(0, c.hp)}/${c.maxHp}${c.shield > 0 ? `  Shield ${Math.round(c.shield)}` : ""}`,
      `Speed ${c.stats.speed}  Skill ${c.stats.skill}  Morale ${c.stats.morale}`,
      st ? `Status: ${st}` : "",
    ].filter(Boolean).join("\n"));
    infoBg.fillStyle(0x1b2433, 0.88); infoBg.fillRoundedRect(10, 116, info.width + 24, info.height + 16, 12);
  }

  /** Turn-order strip: during planning a preview (your critters with cards + every enemy), during battle the real order. */
  private drawOrder(highlight?: string) {
    const o = this.hud.order;
    o.removeAll(true);
    const list = this.planning
      ? sortByTurn(this.b, this.b.critters.filter((c) => c.alive))
      : this.b.order.map((id) => this.b.critters.find((c) => c.id === id)!);
    let x = 420;
    list.forEach((c, i) => {
      const v = this.views.get(c.id)!;
      const big = c.team === 0, w = big ? 96 : 72, h = big ? 60 : 44, cy = 52;
      const g = this.add.graphics();
      const col = c.team === 0 ? ALLY : FOE, on = highlight === c.id;
      g.fillStyle(0xffffff); g.fillRoundedRect(x - 2, cy - h / 2 - 2, w + 4, h + 4, 7);
      g.fillStyle(on ? 0xffc533 : col); g.fillRoundedRect(x, cy - h / 2, w, h, 6);
      g.fillStyle(0xffffff, 0.2); g.fillRoundedRect(x, cy - h / 2, w, h / 2, { tl: 6, tr: 6, bl: 0, br: 0 });
      const p = this.portrait(v, big ? 0.42 : 0.31).setPosition(x + (big ? 30 : 22), cy + 3);
      const n = txt(this, x + w - (big ? 22 : 17), cy, String(i + 1), big ? 40 : 28, "#ffffff", { fontStyle: "bold", stroke: hex(shade(col, -0.4)), strokeThickness: 4 }).setOrigin(0.5);
      // the critter's cards hang under its entry: yours face up, the AI's face down until the reveal
      this.stackFor(c).forEach((card, j) => {
        const m = (card ? miniCard(this, card, j + 1) : cardBack(this, 48, 69)).setPosition(x + w / 2, cy + h / 2 + 40 + j * 20).setName("mini");
        o.add(m);
      });
      o.add([g, p, n]);
      x += w + 10;
    });
    if (!list.length) o.add(txt(this, 420, 52, this.planning ? "Pick cards to see the turn order" : "", 14, "#ffffff", { fontStyle: "bold" }).setOrigin(0, 0.5));
  }

  /** Cards shown under a strip entry. null = face down. */
  private stackFor(c: Critter): (Card | null)[] {
    if (this.planning) {
      return c.team === 0 ? (this.plan[c.id] ?? []).map((u) => this.cardOf(u)) : []; // the AI's picks stay hidden until End Turn
    }
    return c.played.slice(this.used.get(c.id) ?? 0).map((p) => this.b.cards.get(p.cardId)!);
  }

  /* ---------- planning ---------- */

  private startTurn() {
    startRound(this.b);
    this.plan = {};
    this.planning = true;
    this.timeLeft = PLAN_SECONDS;
    for (const v of this.views.values()) this.syncView(v);
    this.foePlan = aiPlan(this.b, 1, this.init0.difficulty, this.init0.seed + this.b.round * 101);
    this.hud.round.setText(`Round ${this.b.round}`);
    this.hud.end.setAlpha(1);
    this.banner(`Round ${this.b.round}`);
    this.drawHand();
  }

  private tick() {
    if (!this.planning) return;
    this.timeLeft--;
    this.hud.timer.setText(`${this.timeLeft}s`);
    if (this.timeLeft <= 0) void this.endTurn();
  }

  private spent() {
    return Object.values(this.plan).flat().reduce((s, uid) => s + this.cardOf(uid).cost, 0);
  }

  private cardOf(uid: number): Card {
    const inst = this.b.teams[0].hand.find((h) => h.uid === uid)!;
    return this.b.cards.get(inst.cardId)!;
  }

  /** Hand grouped per critter (in turn order), each group labeled with the critter and its turn number. */
  private drawHand() {
    for (const o of this.handObjs) o.destroy();
    this.handObjs = [];
    for (const id of this.views.keys()) this.highlight(id, false);
    const t = this.b.teams[0];
    const allies = this.b.critters.filter((c) => c.team === 0);
    const order = sortByTurn(this.b, this.b.critters.filter((c) => c.alive)).map((c) => c.id);
    const groups = allies.map((c) => ({ c, hand: t.hand.filter((h) => h.owner === c.id).sort((x, y) => x.cardId.localeCompare(y.cardId)) })).filter((g) => g.hand.length)
      .sort((x, y) => order.indexOf(x.c.id) - order.indexOf(y.c.id)); // left to right in turn order
    const N = groups.reduce((s, g) => s + g.hand.length, 0), k = groups.length;
    const left = 128, right = 1084, gap = 34, avail = right - left;
    const step = N > k ? Math.min(CARD_W + 4, (avail - (k - 1) * gap - k * CARD_W) / (N - k)) : 0;
    const total = k * CARD_W + (N - k) * step + Math.max(0, k - 1) * gap;
    let x = left + (avail - total) / 2 + CARD_W / 2;
    const selected = new Set(Object.values(this.plan).flat());
    const zoom = 1.9;
    let depth = 1000;
    for (const gr of groups) {
      const x0 = x;
      gr.hand.forEach((inst) => {
        const card = this.b.cards.get(inst.cardId)!;
        const box = drawCard(this, card, 0);
        const isSel = selected.has(inst.uid);
        const cx = x, y = isSel ? HAND_Y - 26 : HAND_Y, d = depth++;
        box.setPosition(cx, y).setDepth(d);
        if (isDisabled(this.b, gr.c, card)) {
          box.add(this.add.rectangle(0, 0, CARD_W, CARD_H, 0x000000, 0.45));
          box.add(txt(this, 0, 0, "DISABLED", 14, "#ff5a5a", { fontStyle: "bold", stroke: "#000", strokeThickness: 4 }).setOrigin(0.5).setAngle(-20));
        }
        if (isSel) {
          const glow = this.add.graphics();
          glow.lineStyle(4, 0xffe27a); glow.strokeRoundedRect(-CARD_W / 2 + 4, -CARD_H / 2 + 6, CARD_W - 8, CARD_H - 10, 10);
          box.addAt(glow, 0);
          const n = (this.plan[gr.c.id] ?? []).indexOf(inst.uid) + 1;
          box.add(this.add.circle(CARD_W / 2 - 10, -CARD_H / 2 + 14, 12, 0xffe27a).setStrokeStyle(3, 0x2a1f3d));
          box.add(txt(this, CARD_W / 2 - 10, -CARD_H / 2 + 14, String(n), 13, "#2a1f3d", { fontStyle: "bold" }).setOrigin(0.5));
        }
        box.setInteractive({ useHandCursor: true });
        const face = box.list.find((o) => o instanceof Phaser.GameObjects.Image) as Phaser.GameObjects.Image;
        let tilt: CardTilt | null = null;
        box.on("pointerover", () => {
          face.setTexture(cardTexture(this, card, CARD_W * zoom)).setDisplaySize(CARD_W, CARD_H);
          const zx = Phaser.Math.Clamp(cx, (CARD_W * zoom) / 2 + 6, W - (CARD_W * zoom) / 2 - 6);
          box.setDepth(2000).setScale(zoom).setPosition(zx, H - 6 - (CARD_H * zoom) / 2);
          this.highlight(gr.c.id, true);
          // the zoomed card as a real 3D plane that tilts toward the pointer, with a moving sheen
          if (hiFx(this) && !isDisabled(this.b, gr.c, card)) tilt = this.cardTilt(face.texture.key, box.x, box.y, CARD_W * zoom, CARD_H * zoom, box);
        });
        box.on("pointermove", (ptr: Phaser.Input.Pointer) => tilt?.aim((ptr.x - box.x) / ((CARD_W * zoom) / 2), (ptr.y - box.y) / ((CARD_H * zoom) / 2)));
        box.on("pointerout", () => {
          tilt?.destroy(); tilt = null;
          face.setTexture(cardTexture(this, card)).setDisplaySize(CARD_W, CARD_H); box.setDepth(d).setScale(1).setPosition(cx, y); this.highlight(gr.c.id, false);
        });
        box.once("destroy", () => tilt?.destroy());
        box.on("pointerdown", () => this.toggle(inst));
        this.handObjs.push(box);
        x += step;
      });
      x += CARD_W - step + gap;
      // group label: portrait + turn number
      const gx = (x0 + (x - CARD_W - gap)) / 2 + 0, gy = HAND_Y + CARD_H / 2 + 5;
      const v = this.views.get(gr.c.id)!;
      const idx = order.indexOf(gr.c.id);
      const label = this.add.container(gx, gy).setDepth(1900);
      label.add(this.portrait(v, 0.34).setPosition(idx >= 0 ? -26 : 0, -4));
      if (idx >= 0) {
        const g = this.add.graphics();
        g.fillStyle(0xffffff); g.fillRoundedRect(2, -18, 44, 36, 7);
        g.fillStyle(ALLY); g.fillRoundedRect(4, -16, 40, 32, 6);
        label.add([g, txt(this, 24, 0, String(idx + 1), 26, "#ffffff", { fontStyle: "bold", stroke: "#164a86", strokeThickness: 4 }).setOrigin(0.5)]);
      }
      this.handObjs.push(label);
    }
    this.refreshPlanText();
  }

  /** A hovered card as a perspective Plane (WebGL) over the flat card, which stays hidden underneath for input. */
  private cardTilt(key: string, x: number, y: number, w: number, h: number, under: Phaser.GameObjects.Container): CardTilt {
    if (!this.textures.exists("cardSheen")) {
      const c = document.createElement("canvas"); c.width = 384; c.height = 256;
      const g = c.getContext("2d")!;
      const grd = g.createLinearGradient(110, 0, 274, 256);
      grd.addColorStop(0, "rgba(255,255,255,0)"); grd.addColorStop(0.45, "rgba(255,255,255,0.0)"); grd.addColorStop(0.5, "rgba(255,255,255,0.55)");
      grd.addColorStop(0.56, "rgba(255,255,255,0.12)"); grd.addColorStop(0.62, "rgba(255,255,255,0.3)"); grd.addColorStop(0.7, "rgba(255,255,255,0)"); grd.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grd; g.fillRect(0, 0, 384, 256);
      this.textures.addCanvas("cardSheen", c);
    }
    const plane = this.add.plane(x, y, key).setDepth(2002);
    const fh = plane.frame.height;
    plane.setScale(h / fh);
    const sheen = this.add.plane(x, y, "cardSheen").setDepth(2003).setBlendMode(Phaser.BlendModes.ADD);
    // the sheen plane shows a sliding third of its texture: same quad as the card, the band moves across it
    const sheenW = plane.frame.width * plane.scaleX, sheenH = fh * plane.scaleY;
    sheen.setScale(sheenW / sheen.frame.width, sheenH / sheen.frame.height);
    const u0 = sheen.vertices.map((v) => v.u);
    const slide = (k: number) => sheen.vertices.forEach((v, i) => v.setUVs((u0[i]! + k) / 3, v.v));
    slide(1.6);
    for (const o of under.list) (o as Phaser.GameObjects.Components.AlphaSingle & Phaser.GameObjects.GameObject).setAlpha?.(0);
    const rot = { x: 0, y: 0 };
    const apply = () => { plane.modelRotation.x = rot.x; plane.modelRotation.y = rot.y; sheen.modelRotation.x = rot.x; sheen.modelRotation.y = rot.y; };
    plane.setAlpha(0); sheen.setAlpha(0);
    this.tweens.add({ targets: [plane, sheen], alpha: 1, duration: 90 });
    return {
      aim: (lx, ly) => {
        lx = Phaser.Math.Clamp(lx, -1, 1); ly = Phaser.Math.Clamp(ly, -1, 1);
        this.tweens.killTweensOf(rot);
        this.tweens.add({ targets: rot, x: ly * 0.32, y: -lx * 0.4, duration: 120, ease: "Sine.out", onUpdate: apply });
        slide(1 - lx * 0.9 - ly * 0.3);
      },
      destroy: () => {
        this.tweens.killTweensOf(rot);
        plane.destroy(); sheen.destroy();
        for (const o of under.list) (o as Phaser.GameObjects.Components.AlphaSingle & Phaser.GameObjects.GameObject).setAlpha?.(1);
      },
    };
  }

  private toggle(inst: CardInstance) {
    if (!this.planning) return;
    const list = (this.plan[inst.owner] ??= []);
    const i = list.indexOf(inst.uid);
    if (i >= 0) list.splice(i, 1);
    else {
      list.push(inst.uid);
      if (checkPlan(this.b, 0, this.plan)) { list.pop(); this.flash("Can't play that card"); sfx.miss(); return; }
    }
    if (!list.length) delete this.plan[inst.owner];
    sfx.click();
    this.drawHand();
  }

  private refreshPlanText() {
    const t = this.b.teams[0], f = this.b.teams[1];
    const left = this.planning ? t.energy - this.spent() : t.energy;
    this.hud.energy.setText(String(left));
    this.tweens.add({ targets: this.orb, level: Math.max(0, Math.min(1, left / RULES.maxEnergy)), duration: 420, ease: "Sine.out" });
    if (this.energyShown >= 0 && left > this.energyShown && !this.planning) {
      this.fx.burst("p:twinkle", 62, 598, { n: 14, tint: [0xffe08a, 0xffffff], add: true, speed: [60, 160], scale: [0.5, 0], life: 600, depth: 905 });
    }
    this.energyShown = left;
    this.hud.deck.setText(String(t.deck.length));
    this.hud.discard.setText(String(t.discard.length));
    this.hud.foe.setText(`AI (${this.init0.difficulty}) · ${f.energy} energy · ${f.hand.length} cards`);
    this.hud.timer.setText(this.planning ? `${this.timeLeft}s` : "");
    this.drawOrder();
  }

  private highlight(cid: string, on: boolean) {
    const v = this.views.get(cid);
    v?.ring.setStrokeStyle(4, 0xffe27a, on ? 1 : 0);
  }

  private async endTurn() {
    if (!this.planning) return;
    this.planning = false;
    this.hud.end.setAlpha(0.4);
    this.hud.timer.setText("");
    for (const v of this.views.values()) this.highlight(v.c.id, false);
    const foePlan = this.foePlan;
    const from = this.b.log.length;
    const plans: [Plan, Plan] = [this.plan, foePlan];
    resolveRound(this.b, plans);
    for (const o of this.handObjs) o.destroy();
    this.handObjs = [];
    this.revealCards();
    this.plan = {}; // those cards left the hand
    this.refreshPlanText();
    await this.wait(700);
    await this.play(this.b.log.slice(from));
    for (const v of this.views.values()) this.syncView(v);
    if (this.b.winner !== undefined) this.result();
    else this.startTurn();
  }

  /** Both sides' cards flip face up in the order strip. */
  private revealCards() {
    this.used.clear();
    this.drawOrder();
    let i = 0;
    for (const m of this.hud.order.list) {
      if ((m as Phaser.GameObjects.GameObject).name !== "mini") continue;
      const o = m as Phaser.GameObjects.Container;
      o.setScale(0, 1.12);
      const delay = (i++ % 4) * 70;
      this.tweens.add({ targets: o, scaleX: 1, scaleY: 1, delay, duration: 260, ease: "Back.out" });
      const shine = this.add.rectangle(0, 0, 48, 69, 0xffffff, 0.85).setBlendMode(Phaser.BlendModes.ADD);
      if (o instanceof Phaser.GameObjects.Container) o.add(shine); else { shine.destroy(); continue; }
      this.tweens.add({ targets: shine, alpha: 0, delay: delay + 120, duration: 320, onComplete: () => shine.destroy() });
    }
    sfx.click();
  }

  /* ---------- playback ---------- */

  private wait(ms: number) { return new Promise<void>((r) => this.time.delayedCall(ms / this.speed, () => r())); }
  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig) {
    return new Promise<void>((r) => this.tweens.add({ ...cfg, duration: (Number(cfg.duration) || 200) / this.speed, onComplete: () => r() }));
  }

  private async play(events: BattleEvent[]) {
    for (const e of events) { this.current = e; await this.handle(e); }
    this.current = null;
  }

  private async handle(e: BattleEvent) {
    const v = (id: string) => this.views.get(id)!;
    switch (e.t) {
      case "shield": {
        const x = v(e.critter); this.setHp(x, x.hp, e.total); this.pop(x.shieldBadge); sfx.shield(); await this.wait(110); break;
      }
      case "act": {
        const x = v(e.critter), card = this.b.cards.get(e.card)!;
        this.used.set(x.c.id, (this.used.get(x.c.id) ?? 0) + 1);
        this.drawOrder(x.c.id);
        this.showPlayed(x, card);
        await this.fx.squash(x.art.root, 1.1, 0.82, 110);
        this.lastAct = { view: x, card };
        if (card.range === "support") await this.fx.support(x, card);
        else await this.wait(260);
        break;
      }
      case "hit": {
        const a = v(e.critter), d = v(e.target), card = this.b.cards.get(e.card)!;
        const moved = await this.fx.attack(a, d, card, e.crit);
        // impact: freeze frame and a white flash on the target
        const heavy = e.crit || e.damage >= 90;
        this.stage.hitStop((e.crit ? 130 : heavy ? 95 : 60) / this.speed);
        if (e.crit) { sfx.crit(panOf(d.root.x)); this.post.crit(); this.damageNumber(d, "CRIT!", "#ffd84a", 26, -54); } else sfx.hit(panOf(d.root.x), card.class);
        if (e.shieldDamage) {
          this.dmgNum(d, `-${Math.round(e.shieldDamage)}`, "shield");
          if (e.shield <= 0 && d.shield > 0) this.shatter(d);
        }
        if (e.damage > 0) this.dmgNum(d, `-${e.damage}`, e.crit ? "crit" : "dmg");
        this.knockback(d, heavy);
        this.setHp(d, e.hp, e.shield);
        if (moved) void this.fx.home(a);
        await this.wait(420);
        break;
      }
      case "miss": { const x = v(e.critter); this.damageNumber(x, e.reason === "fear" ? "Scared!" : "Stunned!", "#d8c8ff", 20); sfx.miss(); await this.wait(350); break; }
      case "heal": {
        const x = v(e.critter), src = this.lastAct;
        if (src && src.card.range === "support" && src.view !== x) await this.fx.toss(src.view, x, src.card);
        this.dmgNum(x, `+${e.amount}`, "heal"); this.setHp(x, e.hp);
        this.light.flash(x.root.x, x.root.y, 0x7dff9a, 200, 1.6, 500 / this.speed);
        this.sparks.setParticleTint(0x7dff9a); this.sparks.setConfig({ speed: { min: 30, max: 90 }, gravityY: -200, scale: { start: 0.6, end: 0 }, lifespan: 700 } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig);
        this.sparks.explode(14, x.root.x, x.root.y + 20);
        sfx.heal(); await this.wait(320); break;
      }
      case "selfDamage": case "poison": { const x = v(e.critter); this.dmgNum(x, `-${e.amount}`, "poison"); this.setHp(x, e.hp); await this.wait(e.t === "poison" ? 140 : 300); break; }
      case "reflect": { const x = v(e.target); this.dmgNum(x, `-${e.damage}`, "dmg"); this.knockback(x, false); this.setHp(x, e.hp); sfx.hit(); await this.wait(300); break; }
      case "status": {
        const x = v(e.critter);
        if (e.removed || e.stacks <= 0) delete x.statuses[e.id];
        else { x.statuses[e.id] = e.stacks; this.damageNumber(x, STATUS_LABEL[e.id], GOOD.includes(e.id) ? "#9dffb0" : "#ffd84a", 15, -24); this.fx.status(x, e.id); }
        this.renderStatus(x, e.removed ? undefined : e.id);
        await this.wait(e.removed ? 0 : 170);
        break;
      }
      case "cleanse": { this.damageNumber(v(e.critter), "Cleansed", "#ffffff", 16); await this.wait(200); break; }
      case "disable": { this.damageNumber(v(e.critter), `${e.what} disabled`, "#ff9f9f", 15, -24); await this.wait(250); break; }
      case "energy": { this.flash(`${e.team === 0 ? "You" : "AI"}: ${e.delta > 0 ? "+" : ""}${e.delta} energy (${e.reason})`); sfx.energy(); this.refreshPlanText(); await this.wait(250); break; }
      case "draw": this.refreshPlanText(); break;
      case "discard": {
        // a card ripped from a hand: show it (yours face up, the AI's face down) flying to the discard pile
        const inst = this.b.teams[e.team].discard.find((d) => d.uid === e.uid);
        const card = inst ? this.b.cards.get(inst.cardId) : undefined;
        const mine = e.team === 0;
        const obj = mine && card ? miniCard(this, card, 0) : cardBack(this, 48, 69);
        if (mine && card) (obj as Phaser.GameObjects.Container).list.slice(1).forEach((o) => (o as Phaser.GameObjects.Components.Visible & Phaser.GameObjects.GameObject).setVisible(false));
        obj.setPosition(W / 2, 380).setDepth(1500).setScale(1.6);
        this.flash(mine ? `Discarded your ${card?.name ?? "card"}` : "Discarded 1 AI card");
        sfx.miss();
        await this.tween({ targets: obj, x: mine ? 40 : W - 70, y: mine ? 684 : 44, scale: 0.6, angle: mine ? -25 : 25, alpha: 0.2, duration: 600, ease: "Quad.in" });
        obj.destroy();
        this.refreshPlanText();
        break;
      }
      case "lastStand": {
        const x = v(e.critter); x.ls.setText(`LAST STAND ${e.ticks}`); x.art.root.setAlpha(0.8);
        x.aura.setFillStyle(0xff3b3b, 0.35);
        this.tweens.add({ targets: x.aura, scale: 1.15, alpha: 0.5, yoyo: true, repeat: -1, duration: 500 });
        this.light.flash(x.root.x, x.root.y, 0xff3b3b, 240, 2.4, 700 / this.speed);
        this.post.tension(true);
        sfx.lastStand(); await this.wait(320); break;
      }
      case "death": {
        const x = v(e.critter); sfx.death();
        x.ls.setText(""); this.tweens.killTweensOf(x.aura); x.aura.setFillStyle(0xff3b3b, 0);
        if (![...this.views.values()].some((o) => o !== x && o.c.alive && o.c.lastStand)) this.post.tension(false);
        // the kill: slow motion, the body breaks into pieces and a soul rises
        this.stage.slow(0.35, 560);
        this.light.flash(x.root.x, x.root.y, 0xffffff, 260, 2.6, 600);
        const body = CLASS_COLOR[x.c.def.bodyClass];
        this.fx.burst("s:rock", x.root.x, x.root.y, { n: 14, tint: [body, shade(body, -0.25), shade(body, 0.25)], speed: [120, 300], angle: [200, 340], grav: 820, rot: true, scale: [0.9, 0.5], life: 900 });
        this.fx.burst("p:smoke", x.root.x, x.root.y + 10, { n: 10, tint: 0xd8d0c0, scale: [0.25, 0.7], alpha: [0.7, 0], speed: [30, 110], life: 900, grav: -40 });
        this.soul(x);
        await this.tween({ targets: x.art.root, alpha: 0.12, scaleY: (x.art.root.getData("sy") as number) * 0.5, y: 24, duration: 500 });
        x.hpText.setText("0"); x.chips.removeAll(true); x.shieldBadge.setVisible(false);
        break;
      }
      case "bloodMoon": {
        this.cameras.main.flash(500, 180, 0, 30);
        this.post.blood();
        this.banner(`Blood Moon -${e.damage}`);
        for (const x of this.views.values()) if (x.c.alive || x.hp > 0) this.dmgNum(x, `-${e.damage}`, "dmg");
        await this.wait(800);
        break;
      }
      default: break;
    }
  }

  /* ---------- movement + effects ---------- */

  /** Hit reaction: white flash, then a red tint fading out; squash and a shove away from the hit. */
  private knockback(d: View, heavy: boolean) {
    const side = d.c.team === 0 ? -1 : 1;
    this.tweens.add({ targets: d.root, x: d.x + side * (heavy ? 26 : 16), duration: 80 / this.speed, yoyo: true, ease: "Quad.out" });
    void this.fx.squash(d.art.root, 0.84, 1.12, 70);
    const imgs = d.art.imgs;
    for (const i of imgs) i.setTintFill(0xffffff);
    this.time.delayedCall(70 / this.speed, () => {
      const from = Phaser.Display.Color.ValueToColor(0xff6b6b), to = Phaser.Display.Color.ValueToColor(0xffffff);
      this.tweens.addCounter({
        from: 0, to: 100, duration: 260 / this.speed,
        onUpdate: (t) => {
          const c = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, 100, t.getValue() ?? 100);
          const col = Phaser.Display.Color.GetColor(c.r, c.g, c.b);
          for (const i of imgs) if (i.active) i.setTint(col);
        },
        onComplete: () => { for (const i of imgs) if (i.active) i.clearTint(); },
      });
    });
  }

  /** A glowing wisp leaving a defeated critter. */
  private soul(x: View) {
    const w = this.add.image(x.root.x, x.root.y - 10, "p:glow").setTint(0xcfe8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.25).setDepth(850);
    const lamp = this.light.follow(w, 0xcfe8ff, 160, 1.2);
    const sp = this.add.particles(0, 0, "p:twinkle", { follow: w, lifespan: 500, frequency: 40, scale: { start: 0.3, end: 0 }, blendMode: "ADD", tint: 0xcfe8ff, speed: 20 }).setDepth(849);
    this.tweens.add({ targets: w, y: w.y - 150, x: w.x + (Math.random() * 40 - 20), scale: 0.12, alpha: 0, duration: 1300, ease: "Sine.in", onComplete: () => { w.destroy(); lamp.stop(); sp.stop(); this.time.delayedCall(600, () => sp.destroy()); } });
  }

  private shatter(d: View) {
    this.sparks.setParticleTint(0x5ab8ff);
    this.sparks.setConfig({ speed: { min: 120, max: 260 }, gravityY: 500, scale: { start: 0.8, end: 0 }, lifespan: 600 } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig);
    this.sparks.explode(16, d.root.x + d.shieldBadge.x, d.root.y + d.shieldBadge.y);
    sfx.shatter();
  }

  private pop(o: Phaser.GameObjects.Container) {
    o.setScale(0.4);
    this.tweens.add({ targets: o, scale: 1, duration: 220 / this.speed, ease: "Back.out" });
  }

  /** Short outlined label that pops, then floats up and fades (statuses, "Stunned!", "CRIT!"). */
  private damageNumber(x: View, s: string, color: string, size = 24, dy = 0) {
    const t = txt(this, x.root.x + (Math.random() * 24 - 12), x.root.y - 24 + dy, s, size, color, { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 6 })
      .setOrigin(0.5).setDepth(1500).setScale(0.3).setShadow(0, 3, "rgba(0,0,0,0.45)", 4, true, true);
    this.tweens.add({ targets: t, scale: 1.15, duration: 140 / this.speed, ease: "Back.out", yoyo: false,
      onComplete: () => this.tweens.add({ targets: t, scale: 1, y: t.y - 54, alpha: 0, delay: 250 / this.speed, duration: 700 / this.speed, ease: "Quad.in", onComplete: () => t.destroy() }) });
  }

  /** Damage / heal numbers in tiers: gradient fill, weight by kind; several in a row stack instead of overlapping. */
  private dmgNum(x: View, s: string, kind: "dmg" | "crit" | "heal" | "shield" | "poison") {
    const ST = {
      dmg: { size: 32, top: "#ffffff", bot: "#ff5a4a", stroke: "#3a0a0a" },
      crit: { size: 46, top: "#fff7b0", bot: "#ff7a00", stroke: "#4a1500" },
      heal: { size: 30, top: "#f0ffe8", bot: "#3fd26a", stroke: "#0d3a1a" },
      shield: { size: 22, top: "#e8f7ff", bot: "#3d9bff", stroke: "#0a2a55" },
      poison: { size: 24, top: "#f6e0ff", bot: "#a04de0", stroke: "#2a0a40" },
    }[kind];
    const now = this.time.now;
    if (now - x.numAt > 450 / this.speed) x.nums = 0;
    x.numAt = now;
    const k = x.nums++;
    const ox = (k % 2 ? 1 : -1) * Math.min(28, k * 12) + (Math.random() * 10 - 5);
    const oy = kind === "shield" ? 26 : -k * 20;
    const t = txt(this, x.root.x + ox, x.root.y - 26 + oy, s, ST.size, "#ffffff", { fontStyle: "bold", stroke: ST.stroke, strokeThickness: kind === "crit" ? 9 : 7 })
      .setOrigin(0.5).setDepth(1500).setShadow(0, 4, "rgba(0,0,0,0.5)", 6, true, false);
    const g = t.context.createLinearGradient(0, 0, 0, ST.size * 1.15);
    g.addColorStop(0.15, ST.top); g.addColorStop(0.85, ST.bot);
    t.setFill(g);
    const sp = this.speed;
    if (kind === "crit") {
      t.setScale(2.4).setAngle(-10).setAlpha(0);
      this.tweens.add({ targets: t, scale: 1, alpha: 1, angle: -6, duration: 160 / sp, ease: "Back.out", onComplete: () => {
        this.tweens.add({ targets: t, x: t.x + 3, duration: 40 / sp, yoyo: true, repeat: 3 });
        this.tweens.add({ targets: t, y: t.y - 70, alpha: 0, scale: 1.1, delay: 520 / sp, duration: 760 / sp, ease: "Quad.in", onComplete: () => t.destroy() });
      } });
    } else if (kind === "heal") {
      t.setScale(0.4);
      this.tweens.add({ targets: t, scale: 1, duration: 200 / sp, ease: "Back.out" });
      this.tweens.add({ targets: t, y: t.y - 80, alpha: 0, delay: 300 / sp, duration: 1000 / sp, ease: "Sine.in", onComplete: () => t.destroy() });
    } else {
      // pops out on a little arc away from the hit, then falls and fades
      const side = x.c.team === 0 ? -1 : 1;
      t.setScale(0.3);
      this.tweens.add({ targets: t, scale: 1.18, duration: 120 / sp, ease: "Back.out", onComplete: () => this.tweens.add({ targets: t, scale: 1, duration: 120 / sp }) });
      this.tweens.add({ targets: t, x: t.x + side * 26, duration: 900 / sp, ease: "Sine.out" });
      this.tweens.add({ targets: t, y: t.y - 46, duration: 360 / sp, ease: "Quad.out", onComplete: () =>
        this.tweens.add({ targets: t, y: t.y + 18, alpha: 0, delay: 220 / sp, duration: 460 / sp, ease: "Quad.in", onComplete: () => t.destroy() }) });
    }
  }

  /** The played card grows over the critter, then fades. */
  private showPlayed(x: View, card: Card) {
    const w = 96, h = Math.round((w * CARD_H) / CARD_W);
    // the card flips in from the turn strip, drops over its critter with a glint, then fades up
    const top = Math.max(x.root.y - 130, h / 2 + 84);
    const img = this.add.image(x.root.x, 96, cardTexture(this, card, w)).setDisplaySize(w, h).setDepth(1400).setAlpha(0);
    const sx = img.scaleX, sy = img.scaleY;
    img.setScale(0, sy * 0.6).setAngle(x.c.team === 0 ? -14 : 14);
    const sp = this.speed;
    this.tweens.add({ targets: img, alpha: 1, y: top, angle: 0, scaleY: sy, duration: 260 / sp, ease: "Back.out" });
    this.tweens.add({ targets: img, scaleX: sx, duration: 200 / sp, ease: "Sine.out", onComplete: () => {
      const glint = this.add.image(img.x - w / 2, top, "p:trace").setAngle(70).setScale(0.35, 0.9).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.9).setDepth(1401);
      this.tweens.add({ targets: glint, x: img.x + w / 2, alpha: 0, duration: 300 / sp, onComplete: () => glint.destroy() });
    } });
    this.tweens.add({ targets: img, alpha: 0, y: top - 24, delay: 850 / sp, duration: 260 / sp, onComplete: () => img.destroy() });
  }

  /* ---------- critter state ---------- */

  /** HP plate: the bar drops at once and a pale "ghost" bar drains behind it; heals fill up smoothly. */
  private setHp(x: View, hp: number, shield?: number) {
    x.hp = hp;
    if (shield !== undefined) x.shield = shield;
    const pct = Math.max(0, hp) / x.c.maxHp, hv = x.hpView;
    this.tweens.killTweensOf(hv);
    const sp = this.speed;
    if (pct < hv.main - 0.0001) {
      hv.ghost = Math.max(hv.ghost, hv.main);
      hv.main = pct;
      this.tweens.add({ targets: hv, ghost: pct, delay: 320 / sp, duration: 480 / sp, ease: "Quad.inOut", onUpdate: () => this.drawHp(x) });
    } else if (pct > hv.main + 0.0001) {
      hv.ghost = pct;
      this.tweens.add({ targets: hv, main: pct, duration: 420 / sp, ease: "Sine.out", onUpdate: () => this.drawHp(x) });
    } else hv.ghost = Math.max(pct, hv.ghost);
    this.tweens.add({ targets: hv, num: Math.max(0, hp), duration: 360 / sp, ease: "Quad.out", onUpdate: () => x.hpText.setText(String(Math.round(hv.num))) });
    this.drawHp(x);
    const s = Math.round(Math.max(0, x.shield));
    x.shieldBadge.setVisible(s > 0 && x.c.alive);
    x.shieldText.setText(String(s));
  }

  private drawHp(x: View) {
    const left = -2, top = -79, w = 60, h = 10;
    const { main, ghost } = x.hpView;
    const g = x.bar;
    g.clear();
    g.fillStyle(0x1b2433, 0.9); g.fillRoundedRect(left + 6, top - 1, w + 2, h + 2, 5);
    g.fillStyle(0x3b4456); g.fillRoundedRect(left + 7, top, w, h, 4);
    if (ghost > main + 0.002) {
      const healing = ghost > main && x.hp / x.c.maxHp >= ghost - 0.001;
      g.fillStyle(healing ? BATTLE.hp.healGhost : BATTLE.hp.ghost, 0.9); g.fillRoundedRect(left + 7, top, Math.max(5, w * ghost), h, 4);
    }
    if (main > 0) {
      const col = main > 0.5 ? BATTLE.hp.high : main > 0.25 ? BATTLE.hp.mid : BATTLE.hp.low;
      g.fillStyle(col); g.fillRoundedRect(left + 7, top, Math.max(5, w * main), h, 4);
      g.fillStyle(shade(col, -0.25)); g.fillRect(left + 9, top + h - 3, Math.max(2, w * main - 4), 2);
      g.fillStyle(0xffffff, 0.4); g.fillRect(left + 9, top + 1, Math.max(2, w * main - 4), 3);
    }
  }

  private syncView(x: View) {
    const c = x.c;
    if (!c.alive) {
      x.art.root.setAlpha(0.12); this.setHp(x, 0, 0); x.chips.removeAll(true); x.ls.setText("");
      this.tweens.killTweensOf(x.aura); x.aura.setFillStyle(0xff3b3b, 0);
      return;
    }
    this.setHp(x, c.hp, c.shield);
    x.statuses = Object.fromEntries(Object.entries(c.statuses).map(([k, s]) => [k, s!.stacks]));
    this.renderStatus(x);
    x.ls.setText(c.lastStand ? `LAST STAND ${c.lastStand}` : "");
    x.art.root.setAlpha(c.lastStand ? 0.8 : 1);
  }

  /** Status icons beside the critter (2 columns), with the stack count; a new one pops in. */
  private renderStatus(x: View, fresh?: StatusId) {
    x.chips.removeAll(true);
    const left = x.c.team === 0, dir = left ? 1 : -1;
    (Object.entries(x.statuses) as [StatusId, number][]).slice(0, 6).forEach(([k, n], i) => {
      const cx = dir * (11 + Math.floor(i / 3) * 25), cy = (i % 3) * 25;
      const icon = this.add.image(cx, cy, `st:${k}`).setDisplaySize(24, 24);
      const items: Phaser.GameObjects.GameObject[] = [icon];
      if (n > 1) items.push(txt(this, cx + 9, cy + 8, String(n), 11, "#ffffff", { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 3 }).setOrigin(0.5));
      const box = this.add.container(0, 0, items);
      x.chips.add(box);
      if (k === fresh) {
        icon.setScale(icon.scaleX * 2.2);
        this.tweens.add({ targets: icon, scaleX: icon.scaleX / 2.2, scaleY: icon.scaleY / 2.2, duration: 260 / this.speed, ease: "Back.out" });
        const ring = this.add.image(cx, cy, "p:ringSoft").setScale(0.05).setTint(statusKind(k) === "good" ? 0x7dffa0 : 0xffd84a).setBlendMode(Phaser.BlendModes.ADD);
        x.chips.add(ring);
        this.tweens.add({ targets: ring, scale: 0.22, alpha: 0, duration: 420 / this.speed, onComplete: () => ring.destroy() });
      }
    });
  }

  private banner(s: string) {
    const t = txt(this, W / 2 - 80, 300, s, 52, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 10 }).setOrigin(0.5).setDepth(1600).setAlpha(0)
      .setShadow(0, 6, "rgba(0,0,0,0.35)", 8, true, false);
    const g = t.context.createLinearGradient(0, 0, 0, 60);
    g.addColorStop(0.2, "#ffffff"); g.addColorStop(0.9, "#ffe08a");
    t.setFill(g);
    this.tweens.add({ targets: t, alpha: 1, x: W / 2, duration: 260, ease: "Back.out", onComplete: () =>
      this.tweens.add({ targets: t, alpha: 0, x: W / 2 + 80, delay: 650, duration: 240, ease: "Quad.in", onComplete: () => t.destroy() }) });
    // a light sweep across the words
    const sweep = this.add.image(W / 2 - 260, 300, "p:trace").setAngle(90).setScale(0.5, 1.4).setTint(0xfff6d0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8).setDepth(1601);
    this.tweens.add({ targets: sweep, x: W / 2 + 260, alpha: 0, delay: 200, duration: 520, ease: "Sine.inOut", onComplete: () => sweep.destroy() });
  }

  private flash(s: string) {
    const t = txt(this, W / 2, 486, s, 16, "#ffe27a", { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 5 }).setOrigin(0.5).setDepth(1600);
    this.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 400, onComplete: () => t.destroy() });
  }

  private result() {
    const won = this.b.winner === 0, draw = this.b.winner === null;
    (won ? sfx.win : sfx.lose)();
    this.hud.menu.setVisible(false);
    this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setDepth(3000);
    const g = this.add.graphics().setDepth(3001);
    g.fillStyle(0x4a2a12); g.fillRoundedRect(W / 2 - 230, 170, 460, 300, 24);
    g.fillStyle(0xf6e6c6); g.fillRoundedRect(W / 2 - 222, 178, 444, 284, 20);
    txt(this, W / 2, 250, draw ? "Draw" : won ? "Victory!" : "Defeat", 64, won ? "#ffcf4a" : "#ffffff", { fontStyle: "bold", stroke: "#3b2414", strokeThickness: 10 }).setOrigin(0.5).setDepth(3002);
    txt(this, W / 2, 318, `Round ${this.b.round}`, 20, "#6b4426", { fontStyle: "bold" }).setOrigin(0.5).setDepth(3002);
    this.button(W / 2 - 100, 400, "Rematch", () => this.scene.restart({ ...this.init0, seed: this.init0.seed + 1 }), 170, 54).setDepth(3002);
    this.button(W / 2 + 100, 400, "Team", () => this.init0.onExit(), 170, 54).setDepth(3002);
  }
}

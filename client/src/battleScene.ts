// Battle screen in the style of Classic: turn-order strip on top, HP plates over the critters,
// hand grouped per critter at the bottom, energy orb bottom-left, End Turn on the right.
import Phaser from "phaser";
import {
  aiPlan, boardPos, checkPlan, chooseTarget, createBattle, isDisabled, previewAttack, previewShield, resolveRound, sortByTurn, startRound, RULES,
  type Battle, type BattleEvent, type Card, type CardInstance, type Critter, type Difficulty, type Plan, type StatusId, type TeamDef,
} from "@game/engine";
import data from "../../data/cards.json";
import { buildArena, type Arena } from "./arena";
import { artKey, artUrl } from "./cardArt";
import { CARD_H, CARD_W, cardBack, cardTexture, drawCard, miniCard } from "./cardView";
import { drawCritter, idle, jiggle, setBaseMood, setMood, walk, type CritterArt, type Look } from "./critterArt";
import { GROUND, legSpots } from "./parts/body";
import { lookFromCards } from "./critterLook";
import { FxKit, preloadFx, selfCast } from "./fx/kit";
import { Lighting } from "./lighting";
import { Post } from "./post";
import { hiFx, hiFxPref, setHiFxPref } from "./quality";
import { allCardsOn, setAllCards } from "./cheats";
import { Stage } from "./stage";
import { makeStatusIcons, statusKind, STATUS_HELP } from "./statusIcons";
import { PlanAid, reasonLabel } from "./planAid";
import { BattleLog } from "./battleLog";
import { isMusicOn, isMuted, loadSamples, panOf, sfx, startAmbience, stopAmbience, toggleMusic, toggleMute } from "./sfx";
import { musicAccent, musicStinger, setHeartbeat, setMusicState, startMusic, stopMusic } from "./music";
import { BATTLE, CLASS_COLOR, CLASS_LABEL, STATUS_LABEL, hex, shade } from "./theme";
import { classBadge, txt } from "./ui";
import { recordResult, tierOf } from "./rating";

const cards = data.cards as Card[];
const W = 1280, H = 720, PLAN_SECONDS = 45;
const HAND_Y = 606; // hand card center
const GOOD: StatusId[] = ["attackUp", "moraleUp", "speedUp"];
const ALLY = BATTLE.ally, FOE = BATTLE.foe;

type CardTilt = { aim: (lx: number, ly: number) => void; destroy: () => void };

export type BattleInit = { team: TeamDef; foe: TeamDef; difficulty: Difficulty; seed: number; onExit: () => void; newFoe: () => TeamDef };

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
  ring: Phaser.GameObjects.Graphics; // selection ring under the feet (see paintRing)
  shadow: Phaser.GameObjects.Image;
  feet: Phaser.GameObjects.Ellipse[]; // small contact shadows under each foot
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
  clear: Phaser.GameObjects.Container;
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
  private lastHit: { a: View; d: View } | null = null; // last hit of the current card (lifesteal drains from it)
  private toasts: Phaser.GameObjects.Container[] = []; // flash() pills on screen, newest last
  private timerRing!: Phaser.GameObjects.Graphics;
  private endGlow!: Phaser.GameObjects.Image;
  private away: View | null = null; // melee attacker still standing by its target (goes home when its cards are done)
  private queue: BattleEvent[] = []; // events being played back, and the index of the current one (for look-ahead)
  private qi = 0;
  private hovered: (() => void) | null = null; // clears the hand card hover in progress
  private stage!: Stage;
  private light!: Lighting;
  private post!: Post;
  private arena!: Arena;
  private orb!: { g: Phaser.GameObjects.Graphics; level: number; t: number };
  private energyShown = -1;
  private aid!: PlanAid;
  private log!: BattleLog;
  private seen = new Set<number>(); // hand cards already shown (new ones fly in from the deck)
  private loggedTo = 0; // battle log events already written to the log panel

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
    // End Turn glow: breathes while cards are picked, faster and red in the last 10 seconds
    if (this.endGlow && this.orb) {
      const k = this.orb.t, urgent = this.planning && this.timeLeft <= 10, picked = this.planning && Object.keys(this.plan).length > 0;
      this.endGlow.setAlpha(urgent ? 0.45 + 0.35 * Math.sin(k * 9) : picked ? 0.3 + 0.2 * Math.sin(k * 3.5) : 0);
    }
    for (const v of this.views.values()) {
      const lift = Math.max(0, -v.art.root.y);
      const k = 1 - Math.min(0.55, lift / 160);
      v.shadow.setDisplaySize(104 * k, 30 * k).setAlpha((v.c.alive ? 1 : 0.4) * (0.35 + 0.65 * k));
      const grounded = v.c.alive ? Math.max(0, 1 - lift / 18) : 0; // the feet's own shadows go the moment it leaves the ground
      for (const f of v.feet) f.setAlpha(0.3 * grounded * v.art.root.alpha).setX((f.getData("x") as number) + v.art.root.x);
    }
  }

  init(d: BattleInit) { this.init0 = d; this.views.clear(); this.handObjs = []; this.plan = {}; this.seen = new Set(); }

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
    this.loggedTo = 0;
    this.input.dragDistanceThreshold = 12;
    this.aid = new PlanAid(this, (id) => { const v = this.views.get(id)!; return { x: v.x, y: v.y }; });
    this.log = new BattleLog(this, () => this.b);
    this.makeHud();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tick() });
    void this.intro().then(() => this.startTurn());
  }

  /** Critters hop in from both sides to their spots, front column first; a click hurries it along. */
  private async intro() {
    const list = [...this.views.values()].sort((a, b) => a.c.def.col - b.c.def.col || a.c.def.row - b.c.def.row || a.c.team - b.c.team);
    const hurry = () => { this.tweens.timeScale = 4; this.time.timeScale = 4; };
    this.input.once("pointerdown", hurry);
    for (const v of list) v.root.setX(v.x + (v.c.team === 0 ? -1 : 1) * 620).setAlpha(0);
    await Promise.all(list.map((v, i) => new Promise<void>((done) => {
      const delay = 200 + i * 140;
      this.time.delayedCall(delay, () => { walk(this, v.art, 760); sfx.step(panOf(v.x)); });
      this.tweens.add({ targets: v.root, alpha: 1, delay, duration: 160 });
      this.tweens.add({ targets: v.art.root, y: -30, delay, duration: 190, ease: "Quad.out", yoyo: true, repeat: 1 });
      this.tweens.add({ targets: v.root, x: v.x, delay, duration: 760, ease: "Sine.out", onComplete: () => {
        void this.fx.squash(v.art.root, 1.16, 0.82, 90);
        jiggle(this, v.art);
        this.fx.burst("p:smoke", v.x, v.y + 40, { n: hiFx(this) ? 8 : 3, tint: 0xe8dcc0, scale: [0.16, 0.42], alpha: [0.55, 0], speed: [30, 90], angle: [190, 350], life: 600 });
        sfx.land(panOf(v.x));
        done();
      } });
    })));
    this.input.off("pointerdown", hurry);
    this.tweens.timeScale = 1; this.time.timeScale = 1;
  }

  /* ---------- arena ---------- */

  private spotXY(team: number, row: number, col: number) {
    const dir = team === 0 ? -1 : 1;
    const p = boardPos(row, col); // same layout the engine measures "closest" with
    return { x: W / 2 + dir * p.x, y: 262 + p.y };
  }
  private spot(c: Critter) { return this.spotXY(c.team, c.def.row, c.def.col); }

  private lookOf(c: Critter): Look {
    return lookFromCards(c.def, (id) => this.b.cards.get(id)!);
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
    const ring = this.add.graphics({ x: 0, y: 49 }).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setData("state", "off");
    this.tweens.add({ targets: ring, scaleX: 1.05, scaleY: 1.08, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" }); // gentle breathing
    const aura = this.add.ellipse(0, 0, 130, 110, 0xff3b3b, 0);
    const shadow = this.add.image(0, 48, "softShadow").setDisplaySize(104, 28);
    const face = c.team === 0 ? 1 : -1;
    // a small contact shadow under each paw (positions from the critter's own anatomy)
    const feet = legSpots(JSON.stringify(look)).map(([lx, far]) => {
      const fx = (lx + 1.5) * 1.04 * face;
      return this.add.ellipse(fx, (GROUND - (far ? 3 : 0)) * 1.04, far ? 14 : 16, far ? 3.6 : 4.4, 0x1a1020, 0.3).setData("x", fx);
    });
    const art = drawCritter(this, look, c.team === 0 ? 1 : -1);
    art.root.setScale(1.04 * (c.team === 0 ? 1 : -1), 1.04);
    art.root.setData("sx", art.root.scaleX).setData("sy", art.root.scaleY);
    this.light.apply(art.imgs);
    idle(this, art);

    // HP plate: class icon, HP number, bar
    const plate = this.add.graphics();
    plate.fillStyle(0x1b2433, 0.55); plate.fillRoundedRect(-62, -106, 124, 24, 12);
    const badge = classBadge(this, c.def.bodyClass, 10).setPosition(-50, -94);
    const hpText = txt(this, -36, -94, "", 14, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setOrigin(0, 0.5);
    const bar = this.add.graphics();

    // shield badge (upper left, next to the HP plate)
    const sg = this.add.graphics();
    sg.fillStyle(0x1f4fa8); sg.fillPoints([{ x: -17, y: -16 }, { x: 17, y: -16 }, { x: 17, y: 2 }, { x: 0, y: 18 }, { x: -17, y: 2 }], true);
    sg.fillStyle(0x3d8bff); sg.fillPoints([{ x: -14, y: -13 }, { x: 14, y: -13 }, { x: 14, y: 1 }, { x: 0, y: 14 }, { x: -14, y: 1 }], true);
    const shieldText = txt(this, 0, -1, "", 13, "#ffffff", { fontStyle: "bold", stroke: "#1f4fa8", strokeThickness: 3 }).setOrigin(0.5);
    const shieldBadge = this.add.container(-80, -94, [sg, shieldText]).setVisible(false); // upper left, beside the HP plate

    const chips = this.add.container(c.team === 0 ? 50 : -50, -42);
    const ls = txt(this, 0, -124, "", 13, "#ff5a5a", { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 4 }).setOrigin(0.5);
    const root = this.add.container(x, y, [aura, shadow, ...feet, ring, art.root, plate, badge, hpText, bar, shieldBadge, chips, ls]);
    root.setDepth(y);
    root.setSize(110, 120).setInteractive({ useHandCursor: false });
    root.on("pointerover", () => this.showInfo(c));
    root.on("pointerout", () => this.showInfo(null));
    const pct = Math.max(0, c.hp) / c.maxHp;
    const v: View = { c, look, root, art, bar, hpText, shieldBadge, shieldText, chips, ls, aura, ring, shadow, feet, hpView: { main: pct, ghost: pct, num: c.hp }, nums: 0, numAt: 0, x, y, hp: c.hp, shield: c.shield, statuses: {} };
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
    menuBg.fillStyle(0x1b2433, 0.92); menuBg.fillRoundedRect(-150, 0, 160, 318, 14);
    const menu = this.add.container(1256, 74, [menuBg]).setDepth(950).setVisible(false);
    const opt = (i: number, label: string, fn: (t: Phaser.GameObjects.Text) => void) => menu.add(this.button(-70, 26 + i * 44, label, fn, 136, 36, true));
    opt(0, "Speed 1x", (b) => { this.speed = this.speed === 1 ? 2 : 1; b.setText(`Speed ${this.speed}x`); });
    opt(1, isMuted() ? "Sound off" : "Sound on", (b) => b.setText(toggleMute() ? "Sound off" : "Sound on"));
    opt(3, "Full screen", () => this.scale.toggleFullscreen());
    opt(2, isMusicOn() ? "Music on" : "Music off", (b) => b.setText(toggleMusic() ? "Music on" : "Music off"));
    opt(4, `Effects: ${hiFxPref() ? "High" : "Low"}`, (b) => { setHiFxPref(!hiFxPref()); b.setText(`Effects: ${hiFxPref() ? "High" : "Low"}`); this.flash("Effects change from the next battle"); });
    opt(5, `All cards: ${allCardsOn() ? "On" : "Off"}`, (b) => {
      setAllCards(!allCardsOn());
      b.setText(`All cards: ${allCardsOn() ? "On" : "Off"}`);
      if (allCardsOn() && this.planning) { this.pullAllCards(); this.drawHand(); this.refreshPlanText(); }
      this.flash(allCardsOn() ? "Cheat: all your cards are in your hand" : "Cheat off from the next round");
    });
    opt(6, "Quit", () => { if (this.scale.isFullscreen) this.scale.stopFullscreen(); this.init0.onExit(); });
    gearBtn.on("pointerdown", () => {
      sfx.click();
      // the gear turns; the menu drops in (or fades out)
      this.tweens.add({ targets: gear, angle: gear.angle + (menu.visible ? -90 : 90), duration: 260, ease: "Back.out" });
      this.tweens.killTweensOf(menu);
      if (menu.visible) this.tweens.add({ targets: menu, alpha: 0, y: 66, duration: 130, ease: "Quad.in", onComplete: () => menu.setVisible(false) });
      else { menu.setVisible(true).setAlpha(0).setY(62); this.tweens.add({ targets: menu, alpha: 1, y: 74, duration: 200, ease: "Back.out" }); }
    });
    gearBtn.on("pointerover", () => this.tweens.add({ targets: gear, scale: 1.1, duration: 120 }));
    gearBtn.on("pointerout", () => this.tweens.add({ targets: gear, scale: 1, duration: 120 }));
    // battle log button (a scroll), under the gear
    const scroll = this.add.graphics();
    scroll.fillStyle(0x1b2433, 0.55); scroll.fillRoundedRect(-22, -20, 44, 40, 10);
    scroll.fillStyle(0xf6e6c6); scroll.fillRoundedRect(-12, -13, 24, 26, 3);
    scroll.fillStyle(0xc9a878); scroll.fillRoundedRect(-15, -15, 30, 6, 3); scroll.fillRoundedRect(-15, 9, 30, 6, 3);
    scroll.lineStyle(2, 0x8a6a42); for (const y of [-4, 1, 6]) scroll.lineBetween(-7, y, 7, y);
    const logBtn = this.add.container(1244, 100, [scroll]).setSize(44, 40).setDepth(901).setInteractive({ useHandCursor: true });
    logBtn.on("pointerdown", () => { sfx.click(); logBtn.setAlpha(this.log.toggle() ? 1 : 0.85); });
    logBtn.setAlpha(0.85);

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
    // planning timer: a ring that drains above End Turn (green → yellow → red)
    this.timerRing = this.add.graphics().setDepth(900);
    const timer = txt(this, 1186, 466, "", 14, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 4 }).setOrigin(0.5).setDepth(901);
    // Clear: unpick every selected card
    const clear = this.button(1186, 584, "✕ Clear cards", () => this.clearPlan(), 150, 34, true).setDepth(901);

    // hover info (left, under the sign)
    const infoBg = this.add.graphics().setDepth(905);
    const info = txt(this, 22, 124, "", 12.5, "#ffffff", { wordWrap: { width: 330 } }).setLineSpacing(3).setDepth(906);
    this.hud = { round, order, deck, discard, energy, energyMax, timer, end, clear, foe, info, infoBg, menu };
  }

  private endButton(x: number, y: number) {
    const w = 188, h = 54;
    // soft glow behind it that breathes while you have cards picked (red and faster when time runs out; see update)
    this.endGlow = this.add.image(x, y + 2, "p:glow").setTint(0xffd35a).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(w + 90, h + 70).setAlpha(0).setDepth(900);
    const bg = this.add.graphics();
    const paint = (hover: boolean) => {
      bg.clear();
      const red = this.planning && this.timeLeft <= 10;
      const [lip, top, bot, rim] = red ? [0x8a1a10, hover ? 0xff8a7a : 0xff6a5a, 0xd8281e, 0xffc8b8] : [0x9a4a00, hover ? 0xffd35a : 0xffc533, 0xff9410, 0xffe9a0];
      bg.fillStyle(lip); bg.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 12);
      bg.fillGradientStyle(top, top, bot, bot, 1); bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
      bg.fillStyle(0xffffff, 0.22); bg.fillRoundedRect(-w / 2 + 6, -h / 2 + 4, w - 12, h / 2 - 6, 8); // glossy top
      bg.lineStyle(3, rim); bg.strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 10);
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
    c.setData("paint", paint);
    this.pressable(c);
    return c;
  }

  /** HUD button feel: lifts a little on hover, squashes down on press and springs back. */
  private pressable(c: Phaser.GameObjects.Container) {
    c.on("pointerover", () => this.tweens.add({ targets: c, scale: 1.05, duration: 120, ease: "Quad.out" }));
    c.on("pointerout", () => this.tweens.add({ targets: c, scale: 1, duration: 140, ease: "Quad.out" }));
    c.on("pointerdown", () => this.tweens.add({ targets: c, scaleX: 0.92, scaleY: 0.86, duration: 60, yoyo: true, ease: "Quad.out" }));
  }

  /** Planning timer ring (empty outside planning). */
  private drawTimer() {
    const g = this.timerRing;
    g.clear();
    if (!this.planning) { this.hud.timer.setText(""); return; }
    const cx = 1186, cy = 466, r = 17, f = Math.max(0, this.timeLeft / PLAN_SECONDS);
    const col = this.timeLeft > 20 ? BATTLE.hp.high : this.timeLeft > 10 ? BATTLE.hp.mid : BATTLE.hp.low;
    g.fillStyle(BATTLE.panel, 0.8); g.fillCircle(cx, cy, r + 5);
    g.lineStyle(5, BATTLE.hp.track); g.strokeCircle(cx, cy, r);
    if (f > 0) { g.lineStyle(5, col); g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2, false); g.strokePath(); }
    this.hud.timer.setText(String(this.timeLeft)).setColor(this.timeLeft > 10 ? "#ffffff" : "#ffb0a0");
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
    this.pressable(c);
    return c;
  }

  private showInfo(c: Critter | null) {
    const { info, infoBg } = this.hud;
    infoBg.clear();
    if (!c) { info.setText(""); this.aid.setHint(); return; }
    if (!info.text) {
      // fades and slides in when it opens (not when it just changes)
      this.tweens.killTweensOf([info, infoBg]);
      info.setAlpha(0).setX(14); infoBg.setAlpha(0).setX(-8);
      this.tweens.add({ targets: info, alpha: 1, x: 22, duration: 150, ease: "Quad.out" });
      this.tweens.add({ targets: infoBg, alpha: 1, x: 0, duration: 150, ease: "Quad.out" });
    }
    const st = Object.entries(c.statuses).map(([k, s]) => `• ${STATUS_LABEL[k as StatusId]}${s!.stacks > 1 ? ` x${s!.stacks}` : ""}${s!.rounds !== null ? ` (${s!.rounds} round${s!.rounds === 1 ? "" : "s"})` : ""}: ${STATUS_HELP[k as StatusId]}`).join("\n");
    const lock = c.target ? this.b.critters.find((x) => x.id === c.target) : undefined;
    if (this.planning && c.team === 1 && c.alive) { const t = chooseTarget(this.b, c, this.b.cards.get(c.def.cards.horn)!); this.aid.setHint(c.id, t?.id); }
    info.setText([
      `${c.def.name} · ${CLASS_LABEL[c.def.bodyClass]}${c.team === 1 ? " (AI)" : ""}`,
      `HP ${Math.max(0, c.hp)}/${c.maxHp}${c.shield > 0 ? `  Shield ${Math.round(c.shield)}` : ""}`,
      `Speed ${c.stats.speed}  Skill ${c.stats.skill}  Morale ${c.stats.morale}`,
      lock && !this.planning ? `Target: ${lock.def.name}` : "",
      st ? `Status:\n${st}` : "",
    ].filter(Boolean).join("\n"));
    infoBg.fillStyle(0x1b2433, 0.88); infoBg.fillRoundedRect(10, 116, info.width + 24, info.height + 16, 12);
  }

  /** Turn-order strip: during planning a preview (your critters with cards + every enemy), during battle the real order. */
  private drawOrder(highlight?: string) {
    const o = this.hud.order;
    for (const it of o.list) this.tweens.killTweensOf(it);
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
      // in battle: the one acting bounces under a gold glow and a pointer; the ones done (or out) fade back
      if (on) {
        const glow = this.add.image(x + w / 2, cy, "p:glow").setTint(0xffd35a).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(w + 50, h + 40).setAlpha(0.7);
        const tip = this.add.triangle(x + w / 2, cy - h / 2 - 12, 0, 0, 16, 0, 8, 10, 0xffe27a).setStrokeStyle(2, 0x7a4a06);
        o.addAt(glow, 0); o.add(tip);
        this.tweens.add({ targets: [g, p, n], y: "-=5", duration: 160, yoyo: true, ease: "Quad.out" });
        this.tweens.add({ targets: tip, y: "-=5", duration: 340, yoyo: true, repeat: -1, ease: "Sine.inOut" });
        this.tweens.add({ targets: glow, alpha: 0.35, duration: 420, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      } else if (!this.planning && (this.used.get(c.id) ?? 0) >= c.played.length) {
        for (const it of [g, p, n]) (it as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(0.45);
      }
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
    if (allCardsOn()) this.pullAllCards();
    for (const e of this.b.log.slice(this.loggedTo)) this.log.add(e);
    this.loggedTo = this.b.log.length;
    this.plan = {};
    this.planning = true;
    this.timeLeft = PLAN_SECONDS;
    for (const v of this.views.values()) this.syncView(v);
    this.foePlan = aiPlan(this.b, 1, this.init0.difficulty, this.init0.seed + this.b.round * 101);
    this.hud.round.setText(`Round ${this.b.round}`);
    this.hud.end.setAlpha(1);
    this.paintEnd();
    this.drawTimer();
    this.banner(`Round ${this.b.round}`);
    if (this.b.round > 1) { this.fx.burst("p:twinkle", 62, 598, { n: hiFx(this) ? 16 : 6, tint: [0xffe08a, 0xffffff], add: true, speed: [60, 170], scale: [0.5, 0], life: 650, depth: 905 }); sfx.energy(); }
    setMusicState({ fight: false });
    this.drawHand(true);
  }

  /** Cheat: your whole deck and discard pile go into your hand. */
  private pullAllCards() {
    const t = this.b.teams[0];
    t.hand.push(...t.deck.splice(0), ...t.discard.splice(0));
  }

  private tick() {
    if (!this.planning) return;
    this.timeLeft--;
    this.drawTimer();
    if (this.timeLeft <= 10) this.paintEnd(); // End Turn turns red
    if (this.timeLeft <= 10 && this.timeLeft > 0) {
      this.tweens.add({ targets: this.hud.timer, scale: 1.45, duration: 90, yoyo: true, ease: "Quad.out" });
      if (this.timeLeft <= 5) sfx.click();
    }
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
  private drawHand(deal = false) {
    for (const o of this.handObjs) o.destroy();
    this.handObjs = [];
    this.hovered?.(); this.aid.showDamage();
    // re-check hover every frame, so a rebuilt card under a still pointer (after a click) gets its hover back
    this.input.setPollAlways();
    for (const id of this.views.keys()) this.highlight(id, false); // keeps the ring on critters that have picked cards
    const t = this.b.teams[0];
    const allies = this.b.critters.filter((c) => c.team === 0);
    const order = sortByTurn(this.b, this.b.critters.filter((c) => c.alive)).map((c) => c.id);
    const selected = new Set(Object.values(this.plan).flat());
    const groups = allies.map((c) => ({ c, hand: t.hand.filter((h) => h.owner === c.id).sort((x, y) => x.cardId.localeCompare(y.cardId)) })).filter((g) => g.hand.length)
      .sort((x, y) => order.indexOf(x.c.id) - order.indexOf(y.c.id)); // left to right in turn order
    const N = groups.reduce((s, g) => s + g.hand.length, 0), k = groups.length;
    const left = 128, right = 1084, gap = 34, avail = right - left;
    const step = N > k ? Math.min(CARD_W + 4, (avail - (k - 1) * gap - k * CARD_W) / (N - k)) : 0;
    const total = k * CARD_W + (N - k) * step + Math.max(0, k - 1) * gap;
    let x = left + (avail - total) / 2 + CARD_W / 2;
    const zoom = 1.55; // hover preview size (x hand card)
    let depth = 1000;
    for (const gr of groups) {
      const x0 = x;
      gr.hand.forEach((inst) => {
        const card = this.b.cards.get(inst.cardId)!;
        const box = drawCard(this, card, 0);
        const isSel = selected.has(inst.uid);
        const cx = x, y = isSel ? HAND_Y - 26 : HAND_Y, d = depth++;
        box.setPosition(cx, y).setDepth(d);
        if (deal) {
          // new cards fly in from the deck and flip; kept cards rise back into the hand
          const fresh = !this.seen.has(inst.uid), k = this.handObjs.length;
          this.seen.add(inst.uid);
          const sx = box.scaleX;
          if (fresh) {
            box.setPosition(1170, 42).setScale(0.28).setAngle(-30);
            this.tweens.add({ targets: box, x: cx, y, angle: 0, scale: sx, delay: 320 + k * 70, duration: 420, ease: "Cubic.out" });
            this.time.delayedCall(320 + k * 70, () => sfx.card(panOf(cx)));
          } else {
            box.setY(y + 170);
            this.tweens.add({ targets: box, y, delay: 120 + k * 35, duration: 320, ease: "Back.out" });
          }
        }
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
        box.setData("uid", inst.uid).setInteractive({ useHandCursor: true });
        // Hover: the hand card itself never moves or grows (so its neighbours stay easy to reach);
        // a big copy that ignores the pointer shows above the hand instead.
        let tilt: CardTilt | null = null, big: Phaser.GameObjects.Container | null = null, ring: Phaser.GameObjects.Graphics | null = null;
        const unhover = () => {
          tilt?.destroy(); tilt = null;
          big?.destroy(); big = null;
          ring?.destroy(); ring = null;
          if (this.hovered === unhover) this.hovered = null;
        };
        box.on("pointerover", () => {
          if (this.input.activePointer.isDown && !box.getData("dragging")) return; // another card is being dragged
          this.hovered?.();
          this.hovered = unhover;
          ring = this.add.graphics();
          ring.lineStyle(4, 0xffffff, 0.95); ring.strokeRoundedRect(-CARD_W / 2 + 2, -CARD_H / 2 + 2, CARD_W - 4, CARD_H - 4, 10);
          box.add(ring);
          // over the hand itself (not up on the arena); it ignores the pointer, so the cards under it still hover
          const bottom = H - 6, z = zoom;
          const bx = Phaser.Math.Clamp(box.x, (CARD_W * z) / 2 + 6, W - (CARD_W * z) / 2 - 6), by = bottom - (CARD_H * z) / 2;
          big = drawCard(this, card, 0).setDepth(2000).setScale(z).setPosition(bx, by);
          (big.list[0] as Phaser.GameObjects.Image).setTexture(cardTexture(this, card, CARD_W * z)).setDisplaySize(CARD_W, CARD_H);
          if (isDisabled(this.b, gr.c, card)) big.add(this.add.rectangle(0, 0, CARD_W, CARD_H, 0x000000, 0.45));
          this.highlight(gr.c.id, true);
          const uids = [...(this.plan[gr.c.id] ?? []).filter((u) => u !== inst.uid), inst.uid];
          this.aid.showDamage(previewAttack(this.b, gr.c.id, uids).find((p) => p.uid === inst.uid));
          // the big card as a real 3D plane that tilts toward the pointer, with a moving sheen
          if (hiFx(this) && !isDisabled(this.b, gr.c, card)) tilt = this.cardTilt((big.list[0] as Phaser.GameObjects.Image).texture.key, bx, by, CARD_W * z, CARD_H * z, big);
        });
        box.on("pointermove", (ptr: Phaser.Input.Pointer) => tilt?.aim((ptr.x - box.x) / (CARD_W / 2), (ptr.y - box.y) / (CARD_H / 2)));
        box.on("pointerout", () => { unhover(); this.aid.showDamage(); this.highlight(gr.c.id, false); });
        box.once("destroy", unhover);
        // click to pick or drop it back; or drag it up onto the board to play it
        this.input.setDraggable(box);
        box.on("pointerup", (ptr: Phaser.Input.Pointer) => { if (ptr.getDistance() < 12) this.toggle(inst); });
        box.on("dragstart", () => {
          unhover(); this.aid.showDamage();
          this.tweens.killTweensOf(box);
          box.setData("dragging", true).setDepth(2100).setScale(1.12);
          this.highlight(gr.c.id, true);
        });
        box.on("drag", (_p: Phaser.Input.Pointer, dx: number, dy: number) => box.setPosition(dx, dy).setAngle(Phaser.Math.Clamp((dx - cx) * 0.03, -10, 10)));
        box.on("dragend", (ptr: Phaser.Input.Pointer) => {
          box.setData("dragging", false);
          const onBoard = ptr.y < HAND_Y - 110;
          if (onBoard && !isSel) { this.toggle(inst); return; } // played (the hand redraws)
          this.highlight(gr.c.id, false);
          this.tweens.add({ targets: box, x: cx, y, scale: 1, angle: 0, duration: 240, ease: "Back.out", onComplete: () => box.setDepth(d) });
        });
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
      const why = checkPlan(this.b, 0, this.plan);
      if (why) {
        list.pop();
        if (!list.length) delete this.plan[inst.owner];
        const broke = why === "not enough energy";
        this.flash(broke ? "Not enough energy" : why.includes("disabled") ? why : "Can't play that card");
        if (broke) this.orbShake(0xff3b3b);
        sfx.miss(); return;
      }
    }
    if (!list.length) delete this.plan[inst.owner];
    sfx.click();
    this.drawHand();
  }

  /** Unpick every card chosen this round. */
  private clearPlan() {
    if (!this.planning) return;
    const was = Object.values(this.plan).flat();
    if (!was.length) { this.tweens.add({ targets: this.hud.clear, x: "+=6", duration: 50, yoyo: true, repeat: 3 }); return; } // nothing to clear: a little shake
    this.plan = {};
    this.drawHand();
    // the picked cards drop back into the hand one by one: their glow and number pop off,
    // and a spark carries each card's energy back to the orb
    const boxes = was.map((uid) => this.handObjs.find((o) => o.getData?.("uid") === uid) as Phaser.GameObjects.Container | undefined).filter((b): b is Phaser.GameObjects.Container => !!b);
    boxes.forEach((box, i) => {
      const delay = i * 70;
      box.setY(HAND_Y - 26);
      this.tweens.add({ targets: box, y: HAND_Y, delay, duration: 300, ease: "Back.out" });
      this.tweens.add({ targets: box, angle: { from: (i % 2 ? 1 : -1) * 5, to: 0 }, delay, duration: 420, ease: "Elastic.out" });
      const glow = this.add.graphics();
      glow.lineStyle(4, 0xffe27a); glow.strokeRoundedRect(-CARD_W / 2 + 4, -CARD_H / 2 + 6, CARD_W - 8, CARD_H - 10, 10);
      const badge = this.add.container(CARD_W / 2 - 10, -CARD_H / 2 + 14, [this.add.circle(0, 0, 12, 0xffe27a).setStrokeStyle(3, 0x2a1f3d)]);
      box.add([glow, badge]);
      this.tweens.add({ targets: glow, alpha: 0, delay, duration: 260, onComplete: () => glow.destroy() });
      this.tweens.add({ targets: badge, scale: 1.8, alpha: 0, delay, duration: 260, ease: "Quad.out", onComplete: () => badge.destroy() });
      this.time.delayedCall(delay, () => {
        if (!box.active) return;
        sfx.card(panOf(box.x));
        this.fx.burst("p:twinkle", box.x, box.y - CARD_H / 2 + 10, { n: hiFx(this) ? 8 : 3, tint: [0xffe27a, 0xffffff], add: true, speed: [40, 120], scale: [0.4, 0], life: 400, depth: 1950 });
        const spark = this.add.circle(box.x, box.y - CARD_H / 2, 7, 0xffe08a).setDepth(1950).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({
          targets: spark, x: 62, y: 598, scale: 0.5, duration: 420, ease: "Cubic.in",
          onComplete: () => {
            spark.destroy();
            this.fx.burst("p:twinkle", 62, 598, { n: hiFx(this) ? 6 : 2, tint: [0xffe08a, 0xffffff], add: true, speed: [40, 110], scale: [0.4, 0], life: 400, depth: 905 });
            if (i === boxes.length - 1) sfx.energy();
          },
        });
      });
    });
  }

  private refreshPlanText() {
    const t = this.b.teams[0], f = this.b.teams[1];
    this.hud.clear.setVisible(this.planning).setAlpha(Object.keys(this.plan).length ? 1 : 0.45);
    const left = this.planning ? t.energy - this.spent() : t.energy;
    this.hud.energy.setText(String(left));
    this.tweens.add({ targets: this.orb, level: Math.max(0, Math.min(1, left / RULES.maxEnergy)), duration: 420, ease: "Sine.out" });
    if (this.energyShown >= 0 && left > this.energyShown && !this.planning) {
      this.fx.burst("p:twinkle", 62, 598, { n: 14, tint: [0xffe08a, 0xffffff], add: true, speed: [60, 160], scale: [0.5, 0], life: 600, depth: 905 });
    }
    // the number bumps when it changes: up = swells, down = squeezes
    if (this.energyShown >= 0 && left !== this.energyShown) {
      this.tweens.add({ targets: this.hud.energy, scale: { from: left > this.energyShown ? 1.45 : 0.7, to: 1 }, duration: 280, ease: "Back.out" });
    }
    this.energyShown = left;
    this.hud.deck.setText(String(t.deck.length));
    this.hud.discard.setText(String(t.discard.length));
    this.hud.foe.setText(`AI (${this.init0.difficulty}) · ${f.energy} energy · ${f.hand.length} cards`);
    this.drawTimer();
    this.drawOrder();
    this.previewShields();
    this.aid.setPlan(this.planning ? Object.entries(this.plan).map(([critter, uids]) => ({ critter, list: previewAttack(this.b, critter, uids) })) : []);
  }

  /** While planning, each ally's shield badge shows the shield its picked cards will give (faded = not yet applied). */
  private previewShields() {
    for (const x of this.views.values()) {
      if (x.c.team !== 0 || !x.c.alive) continue;
      const uids = this.planning ? this.plan[x.c.id] ?? [] : [];
      const s = uids.length ? previewShield(this.b, x.c.id, uids) : 0;
      if (s > 0) { x.shieldBadge.setVisible(true).setAlpha(0.7); x.shieldText.setText(String(s)); }
      else { const real = Math.round(Math.max(0, x.shield)); x.shieldBadge.setVisible(real > 0).setAlpha(1); x.shieldText.setText(String(real)); }
    }
  }

  /** Ring under a critter: bright while one of its cards is hovered or dragged, steady gold while it has picked cards. */
  private highlight(cid: string, hover: boolean) {
    const v = this.views.get(cid);
    if (!v) return;
    const planned = this.planning && v.c.alive && (this.plan[cid]?.length ?? 0) > 0;
    const state = hover ? "hover" : planned ? "planned" : "off";
    if (v.ring.getData("state") === state) return;
    v.ring.setData("state", state);
    (v.ring.getData("fade") as Phaser.Tweens.Tween | undefined)?.stop(); // only the fade, the breathing keeps going
    if (state !== "off") this.paintRing(v.ring, state === "hover");
    v.ring.setData("fade", this.tweens.add({ targets: v.ring, alpha: state === "off" ? 0 : 1, duration: state === "off" ? 160 : 140 }));
  }

  /** Glowing ellipse on the floor: soft halo, bright core line, faint fill and four little sparkle ticks. */
  private paintRing(g: Phaser.GameObjects.Graphics, hot: boolean) {
    const rx = hot ? 60 : 57, ry = hot ? 17 : 16;
    const core = hot ? 0xfff6c8 : 0xffe27a, halo = hot ? 0xffd35a : 0xffb52e;
    g.clear();
    g.fillStyle(halo, hot ? 0.16 : 0.1); g.fillEllipse(0, 0, rx * 2, ry * 2);
    for (const [w, a] of [[16, 0.08], [10, 0.16], [6, 0.3]] as const) { g.lineStyle(w, halo, hot ? a * 1.4 : a); g.strokeEllipse(0, 0, rx * 2, ry * 2); }
    g.lineStyle(hot ? 3.5 : 3, core, 1); g.strokeEllipse(0, 0, rx * 2, ry * 2);
    g.lineStyle(1.5, 0xffffff, hot ? 0.9 : 0.6); g.strokeEllipse(0, -1, rx * 2 - 6, ry * 2 - 3); // inner shine
    g.fillStyle(0xffffff, hot ? 1 : 0.8);
    for (const [px, py] of [[-rx, 0], [rx, 0], [0, ry], [0, -ry]] as const) g.fillPoints([{ x: px - 4, y: py }, { x: px, y: py - 3 }, { x: px + 4, y: py }, { x: px, y: py + 3 }], true);
  }

  private async endTurn() {
    if (!this.planning) return;
    this.planning = false;
    this.hud.end.setAlpha(0.4);
    this.drawTimer();
    this.paintEnd();
    for (const v of this.views.values()) this.highlight(v.c.id, false);
    this.aid.clear();
    setMusicState({ fight: true });
    const foePlan = this.foePlan;
    const from = this.b.log.length;
    const plans: [Plan, Plan] = [this.plan, foePlan];
    resolveRound(this.b, plans);
    const picked = new Set(Object.values(plans[0]).flat());
    for (const o of this.handObjs) {
      const box = o as Phaser.GameObjects.Container;
      const inst = box.getData?.("uid") as number | undefined;
      this.tweens.killTweensOf(box);
      if (inst !== undefined && picked.has(inst)) this.tweens.add({ targets: box, x: W / 2, y: 70, scale: 0.3, alpha: 0, duration: 380, ease: "Cubic.in", onComplete: () => box.destroy() });
      else this.tweens.add({ targets: box, y: (box.y ?? HAND_Y) + 180, alpha: 0.6, duration: 300, ease: "Quad.in", onComplete: () => box.destroy() });
    }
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
    this.queue = events;
    for (let i = 0; i < events.length; i++) { const e = events[i]!; this.qi = i; this.current = e; this.log.add(e); await this.handle(e); }
    this.loggedTo = this.b.log.length;
    await this.goHome();
    this.queue = [];
    this.current = null;
  }

  /** Looking ahead in the playback: does this attacker land another hit before anyone else acts? */
  private hitsAgain(a: View): boolean {
    for (let i = this.qi + 1; i < this.queue.length; i++) {
      const e = this.queue[i]!;
      if (e.t === "hit") return e.critter === a.c.id;
      if (e.t === "act") {
        if (e.critter !== a.c.id) return false;
        const card = this.b.cards.get(e.card)!;
        if (selfCast(card) || card.range === "ranged") return false;
      }
    }
    return false;
  }

  /** The melee attacker still out by its target walks back. */
  private async goHome() {
    const a = this.away;
    if (!a) return;
    this.away = null;
    if (a.c.alive) await this.fx.home(a);
  }

  private async handle(e: BattleEvent) {
    const v = (id: string) => this.views.get(id)!;
    switch (e.t) {
      case "shield": {
        const x = v(e.critter); this.setHp(x, x.hp, e.total); this.pop(x.shieldBadge); this.fx.shieldUp(x); this.shine(x.shieldBadge); sfx.shield(); await this.wait(110); break;
      }
      case "act": {
        const x = v(e.critter), card = this.b.cards.get(e.card)!;
        // a melee attacker stays by its target through all its melee cards; it goes home before
        // someone else acts, or before its own ranged/support card
        if (this.away && (this.away !== x || selfCast(card) || card.range === "ranged")) await this.goHome();
        this.used.set(x.c.id, (this.used.get(x.c.id) ?? 0) + 1);
        this.drawOrder(x.c.id);
        this.showPlayed(x, card);
        await this.fx.squash(x.art.root, 1.1, 0.82, 110);
        this.lastAct = { view: x, card };
        this.lastHit = null;
        musicAccent(card.class);
        setMood(this, x.art, selfCast(card) ? "happy" : "angry", 1100 / this.speed);
        // support and 0-attack cards never go at the enemy: they play on the caster
        if (selfCast(card)) await this.fx.support(x, card);
        else await this.wait(260);
        break;
      }
      case "target": {
        // who it is going for this round, with a quick arrow (and the reason when it is not just the closest)
        this.aid.setHint(e.critter, e.target);
        if (e.reason !== "closest") this.damageNumber(v(e.critter), reasonLabel(e.reason), "#ffe27a", 14, -44);
        this.time.delayedCall(900 / this.speed, () => this.aid.setHint());
        break;
      }
      case "hit": {
        const a = v(e.critter), d = v(e.target), card = this.b.cards.get(e.card)!;
        if (this.away && this.away !== a) await this.goHome();
        const moved = await this.fx.attack(a, d, card, e.crit);
        this.lastHit = { a, d };
        // impact: freeze frame and a white flash on the target
        const heavy = e.crit || e.damage >= 90;
        this.stage.hitStop((e.crit ? 130 : heavy ? 95 : 60) / this.speed);
        if (e.crit) { sfx.crit(panOf(d.root.x)); musicStinger("crit"); this.post.crit(); this.damageNumber(d, "CRIT!", "#ffd84a", 26, -54); } else sfx.hit(panOf(d.root.x), card.class);
        if (e.shieldDamage) {
          this.dmgNum(d, `-${Math.round(e.shieldDamage)}`, "shield");
          if (e.shield <= 0 && d.shield > 0) this.shatter(d);
        }
        if (e.damage > 0) this.dmgNum(d, `-${e.damage}`, e.crit ? "crit" : "dmg");
        this.knockback(d, heavy);
        this.setHp(d, e.hp, e.shield);
        // stays by the target only if its next hit follows; after its last hit it walks back right away
        if (moved) {
          if (this.hitsAgain(a)) this.away = a;
          else { this.away = null; void this.fx.home(a); }
        }
        await this.wait(420);
        break;
      }
      case "miss": {
        const x = v(e.critter);
        this.damageNumber(x, e.reason === "fear" ? "Scared!" : e.reason === "stun" ? "Stunned!" : "No target", "#d8c8ff", 20);
        if (e.reason === "stun") { this.fx.dazed(x); setMood(this, x.art, "sleepy", 900 / this.speed); }
        else if (e.reason === "fear") { this.fx.scared(x); setMood(this, x.art, "hurt", 900 / this.speed); }
        else this.fx.fizzle(x);
        sfx.miss(); await this.wait(420); break;
      }
      case "heal": {
        const x = v(e.critter), src = this.lastAct, hit = this.lastHit;
        if (src && src.card.range === "support" && src.view !== x) await this.fx.toss(src.view, x, src.card);
        // healed off its own hit (lifesteal): the life drains back from the one it hit
        else if (src && src.view === x && hit && hit.a === x && hit.d !== x) await this.fx.drain(hit.d, x);
        this.fx.healed(x); this.glowHp(x, 0x7dff9a);
        this.dmgNum(x, `+${e.amount}`, "heal"); this.setHp(x, e.hp); setMood(this, x.art, "happy", 700 / this.speed);
        this.light.flash(x.root.x, x.root.y, 0x7dff9a, 200, 1.6, 500 / this.speed);
        this.sparks.setParticleTint(0x7dff9a); this.sparks.setConfig({ speed: { min: 30, max: 90 }, gravityY: -200, scale: { start: 0.6, end: 0 }, lifespan: 700 } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig);
        this.sparks.explode(14, x.root.x, x.root.y + 20);
        sfx.heal(); await this.wait(320); break;
      }
      case "selfDamage": case "poison": {
        const x = v(e.critter);
        if (e.t === "poison") this.fx.poisonTick(x); else { this.fx.selfHurt(x); setMood(this, x.art, "hurt", 420 / this.speed); }
        this.dmgNum(x, `-${e.amount}`, "poison"); this.setHp(x, e.hp); await this.wait(e.t === "poison" ? 160 : 300); break;
      }
      case "reflect": {
        const x = v(e.target);
        await this.fx.thorns(v(e.critter), x);
        this.dmgNum(x, `-${e.damage}`, "dmg"); this.knockback(x, false); this.setHp(x, e.hp); sfx.hit(); await this.wait(300); break;
      }
      case "status": {
        const x = v(e.critter);
        if (e.used) this.fx.glint(x.root.x + x.chips.x, x.root.y + x.chips.y, GOOD.includes(e.id) ? 0x9dffb0 : 0xffd84a); // a stack was spent
        else if (e.removed) this.fx.wearOff(x, statusKind(e.id) === "good"); // it ran out
        if (e.removed || e.stacks <= 0) delete x.statuses[e.id];
        else if (e.used) x.statuses[e.id] = e.stacks; // a stack was spent: just the count drops
        else { x.statuses[e.id] = e.stacks; this.damageNumber(x, STATUS_LABEL[e.id], GOOD.includes(e.id) ? "#9dffb0" : "#ffd84a", 15, -24); this.fx.status(x, e.id); }
        this.renderStatus(x, e.removed || e.used ? undefined : e.id);
        await this.wait(e.removed || e.used ? 0 : 170);
        break;
      }
      case "cleanse": { const x = v(e.critter); this.fx.cleansed(x); setMood(this, x.art, "happy", 700 / this.speed); this.damageNumber(x, "Cleansed", "#ffffff", 16); await this.wait(260); break; }
      case "disable": { const x = v(e.critter); this.fx.disabled(x, e.what); this.damageNumber(x, `${e.what} disabled`, "#ff9f9f", 15, 26); await this.wait(300); break; }
      case "energy": {
        // the energy itself flies: a gold gem into the orb when gained, a red one out of it when lost
        const mine = e.team === 0, orb = this.energyPoint(e.team), src = this.lastAct?.view;
        const head = (x: View) => ({ x: x.root.x, y: x.root.y - 40 });
        this.flash(`${mine ? "You" : "AI"}: ${e.delta > 0 ? "+" : ""}${e.delta} energy (${e.reason})`);
        if (e.delta > 0) {
          const from = src && src.c.team === e.team ? head(src) : { x: orb.x, y: orb.y - 90 };
          if (src && src.c.team === e.team) this.damageNumber(src, `+${e.delta} energy`, "#ffd34d", 16, -40);
          await this.fx.gem(from, orb, "gain");
        } else {
          if (mine) this.orbShake(0xff3b3b);
          await this.fx.gem(orb, e.reason === "stolen" && src ? head(src) : null, "lose");
        }
        this.refreshPlanText();
        break;
      }
      case "draw": {
        // extra cards drawn mid-battle: card backs fly from the deck into your hand
        if (e.team === 0) {
          for (let i = 0; i < e.count; i++) {
            const cb = cardBack(this, 48, 69).setPosition(1170, 42).setDepth(1500).setScale(0.5).setAngle(-25);
            this.tweens.add({ targets: cb, x: W / 2 + (i - (e.count - 1) / 2) * 44, y: HAND_Y - 20, angle: 0, scale: 1.1, delay: (i * 90) / this.speed, duration: 480 / this.speed, ease: "Cubic.out",
              onStart: () => sfx.card(panOf(W / 2)),
              onComplete: () => this.tweens.add({ targets: cb, alpha: 0, y: HAND_Y + 10, duration: 200 / this.speed, onComplete: () => cb.destroy() }) });
          }
          this.flash(`Drew ${e.count} card${e.count === 1 ? "" : "s"}`);
          await this.wait(300 + e.count * 90);
        }
        this.refreshPlanText();
        break;
      }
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
        setHeartbeat(true);
        sfx.lastStand(); await this.wait(320); break;
      }
      case "death": {
        const x = v(e.critter); sfx.death(); musicStinger("kill");
        x.ls.setText(""); this.tweens.killTweensOf(x.aura); x.aura.setFillStyle(0xff3b3b, 0);
        if (![...this.views.values()].some((o) => o !== x && o.c.alive && o.c.lastStand)) { this.post.tension(false); setHeartbeat(false); }
        // the kill: slow motion, the body breaks into pieces and a soul rises
        this.stage.slow(0.35, 560);
        this.light.flash(x.root.x, x.root.y, 0xffffff, 260, 2.6, 600);
        const body = CLASS_COLOR[x.c.def.bodyClass];
        this.fx.burst("s:rock", x.root.x, x.root.y, { n: 14, tint: [body, shade(body, -0.25), shade(body, 0.25)], speed: [120, 300], angle: [200, 340], grav: 820, rot: true, scale: [0.9, 0.5], life: 900 });
        this.fx.burst("p:smoke", x.root.x, x.root.y + 10, { n: 10, tint: 0xd8d0c0, scale: [0.25, 0.7], alpha: [0.7, 0], speed: [30, 110], life: 900, grav: -40 });
        this.soul(x);
        // the other side cheers: a little hop and a happy face
        for (const o of this.views.values()) if (o.c.team !== x.c.team && o.c.alive) {
          setMood(this, o.art, "happy", 1200 / this.speed);
          this.tweens.add({ targets: o.art.root, y: -22, delay: 250 + Math.random() * 200, duration: 160, yoyo: true, ease: "Quad.out", onComplete: () => jiggle(this, o.art, 0.7) });
        }
        await this.tween({ targets: x.art.root, alpha: 0.12, scaleY: (x.art.root.getData("sy") as number) * 0.5, y: 24, duration: 500 });
        x.hpText.setText("0"); x.chips.removeAll(true); x.shieldBadge.setVisible(false);
        break;
      }
      case "bloodMoon": {
        this.cameras.main.flash(500, 180, 0, 30);
        this.post.blood();
        setMusicState({ blood: true }); musicStinger("bloodMoon");
        this.banner(`Blood Moon -${e.damage}`, "blood");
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
    const base = this.away === d ? d.root.x : d.x; // an attacker out by its target gets pushed from where it stands
    this.tweens.add({ targets: d.root, x: base + side * (heavy ? 26 : 16), duration: 80 / this.speed, yoyo: true, ease: "Quad.out" });
    void this.fx.squash(d.art.root, 0.84, 1.12, 70);
    setMood(this, d.art, "hurt", 420 / this.speed);
    jiggle(this, d.art, heavy ? 1.3 : 0.9);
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
    // low HP (25% or less, still standing): the bar pulses
    const low = pct > 0 && pct <= 0.25, pulse = x.bar.getData("pulse") as Phaser.Tweens.Tween | null | undefined;
    if (low && !pulse) x.bar.setData("pulse", this.tweens.add({ targets: x.bar, alpha: 0.45, duration: 420, yoyo: true, repeat: -1, ease: "Sine.inOut" }));
    else if (!low && pulse) { pulse.stop(); x.bar.setData("pulse", null).setAlpha(1); }
    this.updateTension();
  }

  /** Music tension from your side's state: low HP or a Critter in Last Stand makes it darker and busier. */
  private updateTension() {
    const mine = [...this.views.values()].filter((v) => v.c.team === 0 && v.c.alive);
    if (!mine.length) return;
    const low = Math.min(...mine.map((v) => Math.max(0, v.hp) / v.c.maxHp));
    let t = Phaser.Math.Clamp((0.5 - low) / 0.4, 0, 1);
    if ([...this.views.values()].some((v) => v.c.alive && v.c.lastStand)) t = Math.max(t, 0.8);
    setMusicState({ tension: t });
  }

  private drawHp(x: View) {
    const left = -2, top = -99, w = 60, h = 10;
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
    for (const o of x.chips.list) this.tweens.killTweensOf(o);
    x.chips.removeAll(true);
    setBaseMood(x.art, x.statuses.fear || x.statuses.sleep || x.statuses.stun ? "sleepy" : "idle");
    const left = x.c.team === 0, dir = left ? 1 : -1;
    (Object.entries(x.statuses) as [StatusId, number][]).slice(0, 6).forEach(([k, n], i) => {
      const cx = dir * (11 + Math.floor(i / 3) * 25), cy = (i % 3) * 25;
      const icon = this.add.image(cx, cy, `st:${k}`).setDisplaySize(24, 24);
      const items: Phaser.GameObjects.GameObject[] = [icon];
      if (n > 1) items.push(txt(this, cx + 9, cy + 8, String(n), 11, "#ffffff", { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 3 }).setOrigin(0.5));
      const box = this.add.container(0, 0, items);
      x.chips.add(box);
      // while planning, a status in its last round blinks (it ends with this round)
      if (this.planning && x.c.statuses[k]?.rounds === 1) this.tweens.add({ targets: box, alpha: 0.4, duration: 520, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      if (k === fresh) {
        icon.setScale(icon.scaleX * 2.2);
        this.tweens.add({ targets: icon, scaleX: icon.scaleX / 2.2, scaleY: icon.scaleY / 2.2, duration: 260 / this.speed, ease: "Back.out" });
        const ring = this.add.image(cx, cy, "p:ringSoft").setScale(0.05).setTint(statusKind(k) === "good" ? 0x7dffa0 : 0xffd84a).setBlendMode(Phaser.BlendModes.ADD);
        x.chips.add(ring);
        this.tweens.add({ targets: ring, scale: 0.22, alpha: 0, duration: 420 / this.speed, onComplete: () => ring.destroy() });
      }
    });
  }

  private banner(s: string, tone: "gold" | "blood" = "gold") {
    const blood = tone === "blood";
    // a ribbon behind the words: dark band with gold (or red) edges and notched ends, unrolling from the middle
    const rib = this.add.graphics();
    const ribbon = this.add.container(W / 2, 300, [rib]).setDepth(1600).setScale(0, 1);
    const t = txt(this, W / 2 - 80, 300, s, 52, "#ffffff", { fontStyle: "bold", stroke: blood ? "#3a0610" : "#1b2433", strokeThickness: 10 }).setOrigin(0.5).setDepth(1600).setAlpha(0)
      .setShadow(0, 6, "rgba(0,0,0,0.35)", 8, true, false);
    const rw = t.width + 150, rh = 80, edge = blood ? 0xff5a5a : BATTLE.gold;
    rib.fillStyle(blood ? 0x4a0a14 : BATTLE.panel, 0.86);
    rib.fillRect(-rw / 2, -rh / 2, rw, rh);
    rib.fillTriangle(-rw / 2 - 34, -rh / 2, -rw / 2, -rh / 2, -rw / 2, rh / 2); rib.fillTriangle(-rw / 2 - 34, rh / 2, -rw / 2 - 14, 0, -rw / 2, rh / 2);
    rib.fillTriangle(rw / 2 + 34, -rh / 2, rw / 2, -rh / 2, rw / 2, rh / 2); rib.fillTriangle(rw / 2 + 34, rh / 2, rw / 2 + 14, 0, rw / 2, rh / 2);
    rib.fillStyle(edge, 0.9); rib.fillRect(-rw / 2, -rh / 2, rw, 3); rib.fillRect(-rw / 2, rh / 2 - 3, rw, 3);
    rib.fillStyle(0xffffff, 0.07); rib.fillRect(-rw / 2, -rh / 2 + 3, rw, rh / 2 - 6);
    const g = t.context.createLinearGradient(0, 0, 0, 60);
    g.addColorStop(0.2, "#ffffff"); g.addColorStop(0.9, blood ? "#ff9a9a" : "#ffe08a");
    t.setFill(g);
    this.tweens.add({ targets: ribbon, scaleX: 1, duration: 240, ease: "Back.out", onComplete: () => {
      for (const sx of [-1, 1]) this.fx.burst("p:twinkle", W / 2 + sx * (rw / 2 + 10), 300, { n: hiFx(this) ? 10 : 4, tint: [edge, 0xffffff], add: true, speed: [50, 150], scale: [0.45, 0], life: 520, depth: 1601 });
    } });
    this.tweens.add({ targets: ribbon, alpha: 0, scaleY: 0.4, delay: 910, duration: 240, ease: "Quad.in", onComplete: () => ribbon.destroy() });
    this.tweens.add({ targets: t, alpha: 1, x: W / 2, duration: 260, ease: "Back.out", onComplete: () =>
      this.tweens.add({ targets: t, alpha: 0, x: W / 2 + 80, delay: 650, duration: 240, ease: "Quad.in", onComplete: () => t.destroy() }) });
    // a light sweep across the words
    const sweep = this.add.image(W / 2 - 260, 300, "p:trace").setAngle(90).setScale(0.5, 1.4).setTint(0xfff6d0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8).setDepth(1601);
    this.tweens.add({ targets: sweep, x: W / 2 + 260, alpha: 0, delay: 200, duration: 520, ease: "Sine.inOut", onComplete: () => sweep.destroy() });
  }

  /** Toast: a dark pill that slides up; newer ones push the older ones up instead of overlapping. */
  private flash(s: string) {
    const t = txt(this, 0, 0, s, 15, "#ffe27a", { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 4 }).setOrigin(0.5);
    const w = t.width + 36, h = 30;
    const bg = this.add.graphics();
    bg.fillStyle(BATTLE.panel, 0.88); bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.lineStyle(2, BATTLE.gold, 0.5); bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const c = this.add.container(W / 2, 500, [bg, t]).setDepth(1600).setAlpha(0).setScale(0.85).setData("y", 486);
    this.toasts = this.toasts.filter((o) => o.active);
    for (const o of this.toasts) {
      const y = (o.getData("y") as number) - 36;
      o.setData("y", y);
      // finish its slide-in at once, so the two moves do not fight over y
      const enter = o.getData("enter") as Phaser.Tweens.Tween | undefined;
      if (enter?.isPlaying()) { enter.stop(); o.setAlpha(1).setScale(1); }
      this.tweens.add({ targets: o, y, duration: 160, ease: "Quad.out" });
    }
    while (this.toasts.length >= 3) { const old = this.toasts.shift()!; this.tweens.killTweensOf(old); this.tweens.add({ targets: old, alpha: 0, duration: 120, onComplete: () => old.destroy() }); }
    this.toasts.push(c);
    c.setData("enter", this.tweens.add({ targets: c, alpha: 1, y: 486, scale: 1, duration: 200, ease: "Back.out" }));
    this.tweens.add({ targets: c, alpha: 0, delay: 1300, duration: 360, onComplete: () => { c.destroy(); this.toasts = this.toasts.filter((o) => o !== c); } });
  }

  /** Paint End Turn for the current state (red in the last 10 seconds) and tint its glow to match. */
  private paintEnd() {
    (this.hud.end.getData("paint") as ((hover: boolean) => void) | undefined)?.(false);
    this.endGlow.setTint(this.planning && this.timeLeft <= 10 ? 0xff5a4a : 0xffd35a);
  }

  /** Screen point of a team's energy: your orb, or the AI's energy line. */
  private energyPoint(team: number) {
    if (team === 0) return { x: 62, y: 598 };
    const f = this.hud.foe;
    return { x: f.x + f.width / 2, y: f.y + f.height / 2 };
  }

  /** The energy orb jolts with a colored flash (energy lost, or not enough for a card). */
  private orbShake(color: number) {
    const e = this.hud.energy;
    this.tweens.add({ targets: e, x: { from: 44, to: 56 }, duration: 45, yoyo: true, repeat: 3, onComplete: () => e.setX(50) });
    this.fx.pop("p:glow", 62, 598, { from: 0.7, to: 1.3, tint: color, add: true, dur: 380, depth: 1650 });
    this.fx.pop("p:ringSoft", 62, 598, { from: 0.2, to: 0.45, tint: color, add: true, dur: 380, depth: 1650 });
  }

  /** A glint on a badge inside a critter view (e.g. the shield badge). */
  private shine(o: Phaser.GameObjects.Container) {
    const p = o.parentContainer;
    this.fx.glint((p?.x ?? 0) + o.x, (p?.y ?? 0) + o.y, 0xbfe6ff);
  }

  /** The HP plate lights up (heals): a glint on the bar and the number swells. */
  private glowHp(x: View, color: number) {
    this.fx.glint(x.root.x + 35, x.root.y - 94, color);
    this.tweens.add({ targets: x.hpText, scale: { from: 1.3, to: 1 }, duration: 260 / this.speed, ease: "Back.out" });
  }

  /** Per-critter totals from the battle log: damage dealt and taken, healing, kills (last hit before death). */
  private matchStats() {
    const st = new Map<string, { dealt: number; taken: number; healed: number; kills: number }>();
    for (const c of this.b.critters) st.set(c.id, { dealt: 0, taken: 0, healed: 0, kills: 0 });
    const lastHit = new Map<string, string>();
    for (const e of this.b.log) {
      if (e.t === "hit") { const d = e.damage + e.shieldDamage; st.get(e.critter)!.dealt += d; st.get(e.target)!.taken += d; lastHit.set(e.target, e.critter); }
      else if (e.t === "reflect") { st.get(e.critter)!.dealt += e.damage; st.get(e.target)!.taken += e.damage; lastHit.set(e.target, e.critter); }
      else if (e.t === "heal") st.get(e.critter)!.healed += e.amount;
      else if (e.t === "death") { const k = lastHit.get(e.critter); if (k && k !== e.critter) st.get(k)!.kills++; }
    }
    return st;
  }

  private result() {
    const won = this.b.winner === 0, draw = this.b.winner === null;
    (won ? sfx.win : sfx.lose)();
    this.hud.menu.setVisible(false);
    // the critters react: winners bounce, losers slump
    for (const v of this.views.values()) {
      if (!v.c.alive) continue;
      const happy = draw ? false : (v.c.team === 0) === won;
      if (happy) { setMood(this, v.art, "happy"); this.tweens.add({ targets: v.art.root, y: -20, duration: 260, yoyo: true, repeat: -1, repeatDelay: 220, ease: "Quad.out" }); }
      else { setMood(this, v.art, "sleepy"); this.tweens.add({ targets: v.art.root, y: 8, scaleY: (v.art.root.getData("sy") as number) * 0.9, duration: 700, ease: "Sine.out" }); }
    }
    const D = 3000, PW = 640, PH = 470, px = W / 2 - PW / 2, py = 120;
    const shade0 = this.add.rectangle(0, 0, W, H, 0x000000, 0).setOrigin(0).setDepth(D);
    this.tweens.add({ targets: shade0, fillAlpha: 0.6, duration: 400 });
    const box = this.add.container(0, -620).setDepth(D + 1);
    const g = this.add.graphics();
    g.fillStyle(0x4a2a12); g.fillRoundedRect(px, py, PW, PH, 24);
    g.fillStyle(0xf6e6c6); g.fillRoundedRect(px + 8, py + 8, PW - 16, PH - 16, 20);
    box.add(g);
    const title = txt(this, W / 2, py + 62, draw ? "Draw" : won ? "Victory!" : "Defeat", 60, won ? "#ffcf4a" : "#ffffff", { fontStyle: "bold", stroke: "#3b2414", strokeThickness: 10 }).setOrigin(0.5);
    box.add([title, txt(this, W / 2, py + 108, `Round ${this.b.round}`, 18, "#6b4426", { fontStyle: "bold" }).setOrigin(0.5)]);

    // your critters: dealt / taken / healed / kills, with a crown on the MVP of the match
    const st = this.matchStats();
    const score = (id: string) => { const x = st.get(id)!; return x.dealt + x.healed * 0.8 + x.kills * 60; };
    const mvp = [...st.keys()].sort((a, b) => score(b) - score(a))[0];
    const cols = [px + 250, px + 350, px + 450, px + 545];
    ["Dealt", "Taken", "Healed", "Kills"].forEach((h, i) => box.add(txt(this, cols[i]!, py + 140, h, 14, "#8a5a32", { fontStyle: "bold" }).setOrigin(0.5)));
    this.b.critters.filter((c) => c.team === 0).forEach((c, i) => {
      const y = py + 182 + i * 58, v = this.views.get(c.id)!, x = st.get(c.id)!;
      const row = this.add.graphics(); row.fillStyle(i % 2 ? 0xecd9b4 : 0xf1e2c2); row.fillRoundedRect(px + 26, y - 26, PW - 52, 52, 10);
      box.add(row);
      box.add(this.portrait(v, 0.34).setPosition(px + 70, y + 2));
      box.add(txt(this, px + 112, y, c.def.name, 16, c.alive ? "#3b2414" : "#9a8060", { fontStyle: "bold" }).setOrigin(0, 0.5));
      [x.dealt, x.taken, x.healed, x.kills].forEach((n, k) => {
        const t = txt(this, cols[k]!, y, "0", 18, "#3b2414", { fontStyle: "bold" }).setOrigin(0.5);
        box.add(t);
        const o = { n: 0 };
        this.tweens.add({ targets: o, n: Math.round(n), delay: 700 + i * 120, duration: 700, ease: "Quad.out", onUpdate: () => t.setText(String(Math.round(o.n))) });
      });
      if (c.id === mvp) {
        const crown = this.add.graphics();
        crown.fillStyle(0xffc533); crown.lineStyle(2, 0x8a5a00);
        const pts = [{ x: -14, y: 8 }, { x: -14, y: -6 }, { x: -7, y: 1 }, { x: 0, y: -10 }, { x: 7, y: 1 }, { x: 14, y: -6 }, { x: 14, y: 8 }];
        crown.fillPoints(pts, true); crown.strokePoints(pts, true);
        const cc = this.add.container(px + 70, y - 30, [crown, txt(this, 0, 18, "MVP", 10, "#8a5a00", { fontStyle: "bold" }).setOrigin(0.5)]).setScale(0);
        box.add(cc);
        this.tweens.add({ targets: cc, scale: 1, delay: 1300, duration: 360, ease: "Back.out" });
      }
    });
    if (mvp && this.views.get(mvp)!.c.team === 1) box.add(txt(this, W / 2, py + 350, `MVP: ${this.views.get(mvp)!.c.def.name} (AI)`, 14, "#8a5a32", { fontStyle: "bold" }).setOrigin(0.5));

    // MMR with a bar filling toward the next tier
    const { rating, delta } = recordResult(draw ? "draw" : won ? "win" : "loss", this.init0.difficulty);
    const tier = tierOf(rating.mmr);
    box.add(txt(this, W / 2, py + 376, `MMR ${rating.mmr}  (${delta >= 0 ? "+" : ""}${delta})  ·  ${tier.name}`, 18, delta >= 0 ? "#2e7d32" : "#b3261e", { fontStyle: "bold" }).setOrigin(0.5));
    const span = 200, base = Math.floor(rating.mmr / span) * span, from = Phaser.Math.Clamp((rating.mmr - delta - base) / span, 0, 1), to = (rating.mmr - base) / span;
    const bar = this.add.graphics(), bw = 300, bx = W / 2 - bw / 2, byy = py + 394;
    const prog = { k: from };
    const paintBar = () => { bar.clear(); bar.fillStyle(0x3b2414, 0.25); bar.fillRoundedRect(bx, byy, bw, 10, 5); bar.fillStyle(Phaser.Display.Color.HexStringToColor(tier.color).color); bar.fillRoundedRect(bx, byy, Math.max(8, bw * prog.k), 10, 5); };
    paintBar(); box.add(bar);
    this.tweens.add({ targets: prog, k: to, delay: 900, duration: 900, ease: "Cubic.out", onUpdate: paintBar });

    const seed = this.init0.seed + 1;
    box.add(this.button(W / 2 - 150, py + PH - 42, "Continue", () => this.scene.restart({ ...this.init0, foe: this.init0.newFoe(), seed }), 140, 50));
    box.add(this.button(W / 2, py + PH - 42, "Rematch", () => this.scene.restart({ ...this.init0, seed }), 140, 50));
    box.add(this.button(W / 2 + 150, py + PH - 42, "Team", () => this.init0.onExit(), 140, 50));
    this.tweens.add({ targets: box, y: 0, duration: 700, ease: "Bounce.out" });
    if (won) this.confetti();
  }

  /** Confetti pieces falling from the top. */
  private confetti() {
    const cols = [0xffcf4a, 0x5ad6ff, 0xff5ad1, 0x8ee04a, 0xffffff, 0xff8a30];
    const n = hiFx(this) ? 120 : 40;
    for (let i = 0; i < n; i++) {
      const p = this.add.rectangle(Math.random() * W, -20 - Math.random() * 300, 8, 14, cols[i % cols.length]).setDepth(3100).setAngle(Math.random() * 360);
      this.tweens.add({ targets: p, y: H + 40, x: p.x + (Math.random() * 160 - 80), angle: p.angle + 360 + Math.random() * 360, scaleX: { from: 1, to: 0.3 }, duration: 2200 + Math.random() * 1600, delay: Math.random() * 600, ease: "Sine.in", onComplete: () => p.destroy() });
    }
  }
}

// Card Explorer "▶ Animation": plays one card's animation between dummy critters (Prev / Next to step through the list).
import Phaser from "phaser";
import type { Card, CardClass, Part, StatusId } from "@game/engine";
import data from "../../../data/cards.json";
import { artKey, artUrl } from "../cardArt";
import { cardTexture } from "../cardView";
import { buildArena, type Arena } from "../arena";
import { drawCritter, idle, type Look } from "../critterArt";
import { Lighting } from "../lighting";
import { hiFx } from "../quality";
import { loadSamples, sfx } from "../sfx";
import { txt } from "../ui";
import { FxKit, preloadFx, selfCast, type Actor } from "./kit";

const cards = data.cards as Card[];
const W = 1280, H = 720;
const PARTS: Part[] = ["horn", "mouth", "back", "tail"];

export type PreviewInit = { list: Card[]; index: number; onExit: () => void };

type Dummy = Actor & { c: { team: number } };

function lookFor(cls: CardClass, main?: Card): Look {
  const parts = Object.fromEntries(PARTS.map((p) => {
    const k = main && main.part === p ? main : cards.find((x) => x.class === cls && x.part === p) ?? cards.find((x) => x.part === p)!;
    return [p, { cls: k.class, name: k.id }];
  })) as Look["parts"];
  return { body: cls, eyes: cls, ears: cls, parts };
}

export class FxPreviewScene extends Phaser.Scene {
  private init0!: PreviewInit;
  private fx!: FxKit;
  private light!: Lighting;
  private arena!: Arena;
  private a!: Dummy;
  private ally!: Dummy;
  private d!: Dummy;
  private cardImg?: Phaser.GameObjects.Image;
  private label!: Phaser.GameObjects.Text;
  private busy = false;
  private crit = false;
  private speedX = 1;

  constructor() { super("fxPreview"); }

  init(d: PreviewInit) { this.init0 = d; this.busy = false; }

  preload() {
    this.load.on("loaderror", () => { /* no local art */ });
    preloadFx(this);
    for (const c of this.init0.list) if (!this.textures.exists(artKey(c))) this.load.image(artKey(c), artUrl(c));
  }

  create() {
    this.light = new Lighting(this);
    this.fx = new FxKit(this, () => this.speedX, { light: this.light, decal: (x, y, k, t) => this.arena.decal(x, y, k, t) });
    void loadSamples();
    this.arena = buildArena(this, [330, 470, 830].map((x) => ({ x, y: 410 })), this.light.on, hiFx(this));

    this.label = txt(this, W / 2, 40, "", 26, "#ffffff", { fontStyle: "bold", stroke: "#1b2433", strokeThickness: 6 }).setOrigin(0.5).setDepth(2000);
    const btn = (x: number, s: string, fn: (t: Phaser.GameObjects.Text) => void) => {
      const t = txt(this, x, H - 50, s, 22, "#ffffff", { fontStyle: "bold", backgroundColor: "#4a2a12", padding: { x: 16, y: 8 } })
        .setOrigin(0.5).setDepth(2000).setInteractive({ useHandCursor: true });
      t.on("pointerdown", () => { sfx.click(); fn(t); });
      return t;
    };
    btn(150, "Back", () => this.init0.onExit());
    btn(420, "◀ Prev", () => this.step(-1));
    btn(W / 2, "Replay", () => void this.run());
    btn(860, "Next ▶", () => this.step(1));
    btn(1040, "Crit: off", (t) => { this.crit = !this.crit; t.setText(`Crit: ${this.crit ? "on" : "off"}`); });
    btn(1180, "1x", (t) => { this.speedX = this.speedX === 1 ? 2 : 1; t.setText(`${this.speedX}x`); });
    this.input.keyboard?.on("keydown-RIGHT", () => this.step(1));
    this.input.keyboard?.on("keydown-LEFT", () => this.step(-1));
    this.input.keyboard?.on("keydown-SPACE", () => void this.run());
    this.setup();
  }

  private step(dir: number) {
    const n = this.init0.list.length;
    this.init0.index = (this.init0.index + dir + n) % n;
    this.setup();
  }

  private get card() { return this.init0.list[this.init0.index]!; }

  private dummy(look: Look, team: number, x: number, y: number): Dummy {
    const f = team === 0 ? 1 : -1;
    const art = drawCritter(this, look, f as 1 | -1);
    art.root.setScale(1.04 * f, 1.04);
    art.root.setData("sx", art.root.scaleX).setData("sy", art.root.scaleY);
    this.light.apply(art.imgs);
    idle(this, art);
    const shadow = this.add.image(0, 40, "softShadow").setDisplaySize(104, 30);
    const root = this.add.container(x, y, [shadow, art.root]).setDepth(y);
    return { root, art, x, y, c: { team } };
  }

  private setup() {
    if (this.busy) return;
    for (const v of [this.a, this.ally, this.d]) v?.root.destroy();
    const card = this.card;
    const foeCls: CardClass = card.class === "plant" ? "beast" : "plant";
    this.ally = this.dummy(lookFor(card.class), 0, 330, 410);
    this.a = this.dummy(lookFor(card.class, card), 0, 470, 410);
    this.d = this.dummy(lookFor(foeCls), 1, 830, 410);
    this.label.setText(`${this.init0.index + 1}/${this.init0.list.length}  ${card.name}  ·  ${card.partName} (${card.range})`);
    this.cardImg?.destroy();
    this.cardImg = this.add.image(W - 110, 200, cardTexture(this, card, 150)).setDisplaySize(150, 214).setDepth(2000);
    void this.run();
  }

  private async run() {
    if (this.busy) return;
    this.busy = true;
    const card = this.card, a = this.a, d = this.d;
    await this.fx.squash(a.art.root, 1.1, 0.82, 110);
    if (selfCast(card)) {
      await this.fx.support(a, card);
      const heal = card.effects.flatMap((e) => e.do).find((x) => x.heal);
      if (heal?.heal?.to === "frontline" || card.effects.some((e) => e.do.some((x) => x.status?.to === "frontline"))) await this.fx.toss(a, this.ally, card);
      if (heal) this.number(heal.heal!.to === "frontline" ? this.ally : a, `+${heal.heal!.amount}`, "#5fe07a");
    } else {
      // multi-hit cards (e.g. "Strikes 3 times") play one attack per strike, like the battle does
      const strikes = Math.max(1, ...card.effects.flatMap((e) => e.do).map((x) => x.strikes ?? 1));
      for (let i = 0; i < strikes; i++) {
        const moved = await this.fx.attack(a, d, card, this.crit);
        this.number(d, `-${card.attack}`, "#ff4d4d");
        this.tweens.add({ targets: d.root, x: d.x + 16, duration: 80, yoyo: true });
        if (this.crit) sfx.crit(); else sfx.hit();
        // a melee attacker stays by the target between strikes and goes home after the last one
        if (i < strikes - 1) await this.fx.wait(moved ? 420 : 260);
        else if (moved) void this.fx.home(a);
      }
    }
    await this.fx.wait(300);
    for (const act of card.effects.flatMap((e) => e.do)) {
      const st = act.status;
      if (!st) continue;
      const who = st.to === "target" || st.to === "attacker" ? [d] : st.to === "team" ? [a, this.ally] : st.to === "frontline" ? [this.ally] : [a];
      for (const w of who) this.fx.status(w, st.id as StatusId);
      await this.fx.wait(250);
    }
    await this.fx.wait(500);
    this.busy = false;
  }

  private number(x: Dummy, s: string, color: string) {
    const t = txt(this, x.root.x, x.root.y - 40, s, 28, color, { fontStyle: "bold", stroke: "#1b1530", strokeThickness: 6 }).setOrigin(0.5).setDepth(1500);
    this.tweens.add({ targets: t, y: t.y - 60, alpha: 0, delay: 300, duration: 700, onComplete: () => t.destroy() });
  }
}

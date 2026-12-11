// Original procedural critters: a soft blob body, four legs, and a drawing for every named part (parts/).
// Facing right, 3/4 view (both eyes on the front). Body center at (0, 0), about 116 x 86.
import Phaser from "phaser";
import type { CardClass, Part } from "@game/engine";
import { alphaBox, bake, crop, type BakeOpts } from "./paint";
import { anchors, bodyColors, drawBody, drawCheeks, drawLegs } from "./parts/body";
import { drawMood, EYE_SPOTS, type Mood } from "./parts/faces";
import { drawEar, drawEye, drawPart } from "./parts/index";
import { CanvasPen, makeCanvas, type Pen, type Pt } from "./pen";
import { CLASS_COLOR, shade } from "./theme";

export type Look = {
  body: CardClass;
  eyes: CardClass;
  ears: CardClass;
  eyesName?: string;
  earsName?: string;
  parts: Record<Part, { cls: CardClass; name: string }>;
};

const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

type G = Pen;

function ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 24): Pt[] {
  const c = Math.cos(rot), s = Math.sin(rot);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    return { x: cx + x * c - y * s, y: cy + x * s + y * c };
  });
}

function fill(g: G, color: number, pts: Pt[], outline = true) {
  g.fillStyle(color, 1);
  g.fillPoints(pts, true);
  if (outline) { g.lineStyle(3, shade(color, -0.45), 1); g.strokePoints(pts, true); }
}
const tri = (a: Pt, b: Pt, c: Pt) => [a, b, c];
const P = (x: number, y: number): Pt => ({ x, y });

/* ---------- parts ---------- */

function drawTail(g: G, cls: CardClass, v: number) {
  const c = CLASS_COLOR[cls], k = 0.85 + v * 0.15;
  switch (cls) {
    case "aquatic": fill(g, c, tri(P(0, 0), P(-34 * k, -24 * k), P(-34 * k, 24 * k))); fill(g, shade(c, 0.3), tri(P(-6, 0), P(-24 * k, -10), P(-24 * k, 10)), false); break;
    case "beast": for (const [x, y, r] of [[-12, -4, 15], [-26, -14, 11], [-34, -26, 8]] as const) fill(g, c, ellipse(x * k, y * k, r * k, r * k)); break;
    case "bird": for (const a of [-0.5, 0, 0.5]) fill(g, a ? c : shade(c, 0.25), ellipse(-22 * k, a * 22, 22 * k, 7, a * 0.8)); break;
    case "bug": for (let i = 0; i < 3; i++) fill(g, shade(c, -i * 0.1), ellipse(-10 - i * 12 * k, -i * 4, 9 - i, 8 - i)); fill(g, shade(c, -0.4), tri(P(-42 * k, -16), P(-50 * k, -30), P(-36 * k, -20))); break;
    case "plant": fill(g, c, ellipse(-26 * k, -12, 26 * k, 11, -0.5)); g.lineStyle(2, shade(c, -0.4)); g.lineBetween(-4, -2, -46 * k, -24); break;
    case "reptile": fill(g, c, tri(P(0, -12), P(0, 12), P(-46 * k, -6))); for (let i = 0; i < 3; i++) fill(g, shade(c, -0.25), tri(P(-8 - i * 12, -8 + i * 1.5), P(-14 - i * 12, -18 + i * 3), P(-20 - i * 12, -6 + i * 1.5))); break;
    default: fill(g, c, ellipse(-20, 0, 20, 8));
  }
}

function drawBack(g: G, cls: CardClass, v: number) {
  const c = CLASS_COLOR[cls], k = 0.85 + v * 0.15;
  switch (cls) {
    case "aquatic": fill(g, c, tri(P(-24, 2), P(16, 2), P(-6 * k, -34 * k))); break;
    case "beast": for (let i = 0; i < 3 + v; i++) fill(g, shade(c, -0.1 * (i % 2)), tri(P(-24 + i * 12, 4), P(-12 + i * 12, 4), P(-20 + i * 12, -18 * k))); break;
    case "bird": fill(g, shade(c, 0.25), ellipse(-10, -6, 32 * k, 16, -0.35)); fill(g, c, ellipse(-18, -2, 20 * k, 9, -0.35), false); break;
    case "bug": fill(g, c, ellipse(-4, 0, 34 * k, 22)); g.fillStyle(shade(c, -0.5)); for (const [x, y] of [[-16, -6], [0, -12], [12, -4]] as const) g.fillCircle(x, y, 4); g.lineStyle(2, shade(c, -0.5)); g.lineBetween(-4, -22, -4, 20); break;
    case "plant": g.lineStyle(3, shade(c, -0.4)); g.lineBetween(-4, 4, -4, -20 * k); fill(g, c, ellipse(-16, -22 * k, 14, 7, 0.5)); fill(g, shade(c, 0.2), ellipse(8, -26 * k, 14, 7, -0.5)); break;
    case "reptile": for (let i = 0; i < 3; i++) fill(g, shade(c, -0.15 * i), tri(P(-26 + i * 16, 4), P(-10 + i * 16, 4), P(-18 + i * 16, (-20 + i * 2) * k))); break;
    default: fill(g, c, ellipse(-4, -4, 24, 12));
  }
}

function drawEars(g: G, cls: CardClass) {
  const c = CLASS_COLOR[cls];
  switch (cls) {
    case "beast": case "bug": fill(g, c, tri(P(-14, -26), P(2, -30), P(-10, -50))); fill(g, shade(c, 0.35), tri(P(-11, -30), P(-2, -32), P(-9, -44)), false); break;
    case "bird": fill(g, c, ellipse(-8, -36, 6, 14, -0.4)); break;
    case "aquatic": fill(g, c, ellipse(-10, -30, 14, 8, -0.6)); break;
    case "plant": fill(g, c, ellipse(-10, -38, 7, 15, -0.3)); break;
    default: fill(g, c, ellipse(-10, -34, 10, 12, -0.3));
  }
}

function drawHorn(g: G, cls: CardClass, v: number) {
  const c = CLASS_COLOR[cls], k = 0.85 + v * 0.15;
  switch (cls) {
    case "aquatic": fill(g, c, ellipse(20, -44, 11 * k, 11 * k)); fill(g, shade(c, 0.35), ellipse(22, -46, 5, 5), false); break;
    case "beast": g.lineStyle(5, shade(c, -0.35)); g.lineBetween(16, -34, 22, -60 * k); g.lineBetween(20, -50 * k, 32, -58 * k); g.lineStyle(3, c); g.lineBetween(16, -34, 22, -60 * k); break;
    case "bird": for (const [x, r] of [[14, -0.3], [24, 0.1], [32, 0.5]] as const) fill(g, x === 24 ? shade(c, 0.3) : c, ellipse(x, -46 * k, 5, 14 * k, r)); break;
    case "bug": g.lineStyle(3, shade(c, -0.4)); g.lineBetween(14, -34, 6, -62 * k); g.lineBetween(24, -32, 34, -60 * k); g.fillStyle(c); g.fillCircle(6, -62 * k, 5); g.fillCircle(34, -60 * k, 5); break;
    case "plant": for (let i = 0; i < 5; i++) fill(g, shade(c, 0.25), ellipse(20 + Math.cos(i * 1.26) * 8, -48 + Math.sin(i * 1.26) * 8, 6, 6)); fill(g, 0xfff1a8, ellipse(20, -48, 5, 5)); break;
    case "reptile": fill(g, c, tri(P(10, -34), P(28, -34), P(16, -62 * k))); break;
    default: fill(g, c, tri(P(12, -34), P(26, -34), P(20, -54)));
  }
}

function drawEyes(g: G, cls: CardClass) {
  const ink = 0x2a1f3d;
  g.fillStyle(0xffffff); g.fillCircle(26, -10, 10); g.lineStyle(2, ink); g.strokeCircle(26, -10, 10);
  g.fillStyle(ink);
  switch (cls) {
    case "aquatic": g.fillCircle(29, -10, 6); g.fillStyle(0xffffff); g.fillCircle(31, -13, 2.5); break;
    case "beast": g.fillCircle(29, -9, 4.5); g.lineStyle(3, ink); g.lineBetween(16, -22, 34, -18); break;
    case "bird": g.fillCircle(29, -10, 4.5); g.lineStyle(2, ink); g.lineBetween(30, -20, 36, -24); break;
    case "bug": g.fillStyle(0x7a1d1d); g.fillEllipse(27, -10, 16, 18); g.fillStyle(0xffffff); g.fillCircle(30, -14, 2); break;
    case "plant": g.fillCircle(29, -7, 4); g.fillStyle(CLASS_COLOR.plant); g.fillRect(15, -21, 22, 9); g.lineStyle(2, ink); g.lineBetween(15, -12, 37, -12); break;
    case "reptile": g.fillStyle(0xf5d44a); g.fillCircle(27, -10, 8); g.fillStyle(ink); g.fillEllipse(28, -10, 3.5, 13); break;
    default: g.fillCircle(29, -10, 5);
  }
}

function drawMouth(g: G, cls: CardClass) {
  const c = CLASS_COLOR[cls], ink = 0x2a1f3d;
  switch (cls) {
    case "aquatic": g.lineStyle(3, shade(c, -0.4)); g.strokeCircle(44, 12, 5); break;
    case "beast": g.lineStyle(3, ink); g.beginPath(); g.arc(36, 8, 10, 0.2, 1.4); g.strokePath(); g.fillStyle(0xffffff); g.fillTriangle(38, 16, 42, 16, 40, 22); break;
    case "bird": fill(g, shade(c, -0.15), tri(P(38, 2), P(38, 16), P(58, 9))); break;
    case "bug": fill(g, shade(c, -0.3), tri(P(40, 6), P(54, 4), P(46, 14))); fill(g, shade(c, -0.3), tri(P(40, 14), P(54, 18), P(46, 10))); break;
    case "plant": g.lineStyle(3, shade(c, -0.45)); g.beginPath(); g.arc(38, 6, 9, 0.3, 1.5); g.strokePath(); break;
    case "reptile": g.lineStyle(3, ink); g.lineBetween(30, 14, 48, 10); g.fillStyle(0xffffff); g.fillTriangle(36, 13, 40, 12, 38, 18); g.fillTriangle(42, 12, 46, 11, 44, 16); break;
    default: g.lineStyle(3, ink); g.lineBetween(34, 12, 46, 12);
  }
}

/* ---------- critter ---------- */

export type PartName = "tail" | "feet" | "back" | "ears" | "ear2" | "body" | "horn" | "mouth" | "eyes" | Mood;
export type { Mood };
const MOODS: Mood[] = ["angry", "hurt", "happy", "sleepy"];
const isMood = (n: PartName): n is Mood => (MOODS as string[]).includes(n);
/** A layer: drawn in its own frame with the pivot at (0,0), placed at (x, y) on the body, rotated, scaled.
 *  `post` runs on the painted layer only (source-atop: it can only touch what the layer drew), `over` after it. */
type Draw = (c: CanvasRenderingContext2D) => void;
type Layer = { x: number; y: number; rot: number; sx: number; k: number; name: PartName; draw: Draw; post?: Draw };

/** Where each part sits on the default (round) body, for card art and the fallback shapes. Real critters use anchors(seed). */
const AT = anchors("");
/** Size of each part layer against the body: big enough to read, small enough to belong to the head and back. */
const K = { tail: 1.0, back: 1.05, horn: 0.95, ears: 1.0, mouth: 0.95, eyes: 0.92 } as const;

const rgbaOf = (n: number, a: number) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
/** One shared light and color: every part takes a little of the body's color, darkens toward its root (where it grows
 *  out of the body) and, when it sits behind the body, a little more overall. Runs with source-atop. */
function rooted(skin: number, root: [number, number], radius: number, depth = 0): Draw {
  return (c) => {
    c.fillStyle = rgbaOf(skin, 0.12); c.fillRect(-200, -200, 400, 400);
    const g = c.createRadialGradient(root[0], root[1], 0, root[0], root[1], radius);
    g.addColorStop(0, "rgba(25,12,40,0.42)"); g.addColorStop(0.55, "rgba(25,12,40,0.16)"); g.addColorStop(1, "rgba(25,12,40,0)");
    c.fillStyle = g; c.fillRect(-200, -200, 400, 400);
    if (depth) { c.fillStyle = `rgba(25,12,40,${depth})`; c.fillRect(-200, -200, 400, 400); }
  };
}
/** A skin collar over the root of a part that grows out of the front of the body (horn): it reads as grown, not stuck on. */
function collar(c: CanvasRenderingContext2D, skin: number, rx: number, ry: number) {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, rgbaOf(skin, 1)); g.addColorStop(0.55, rgbaOf(skin, 0.92)); g.addColorStop(1, rgbaOf(skin, 0));
  c.save(); c.translate(0, 2); c.scale(rx, ry); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore();
}

/** A named part, or the old class shape when the name has no drawing yet. */
function partDraw(part: Part, cls: CardClass, name: string): (c: CanvasRenderingContext2D) => void {
  return (c) => {
    if (drawPart(c, part, name)) return;
    const v = hash(name) % 3, pen = new CanvasPen(c);
    c.save();
    if (part === "tail") { c.translate(10, 0); drawTail(pen, cls, v); }
    else if (part === "back") { c.translate(10, 6); drawBack(pen, cls, v); }
    else if (part === "horn") { c.translate(-AT.horn[0], -AT.horn[1]); drawHorn(pen, cls, v); }
    else { c.translate(-AT.mouth[0], -AT.mouth[1]); drawMouth(pen, cls); }
    c.restore();
  };
}

/** The critter as positioned layers (same for Phaser and canvas). */
function layers(look: Look): Layer[] {
  const P = look.parts, seed = JSON.stringify(look), at = anchors(seed);
  const skin = bodyColors(look.body, seed).main;
  const L = (name: PartName, [x, y]: readonly [number, number], draw: Draw, rot = 0, sx = 1, k = 1, post?: Draw): Layer => ({ x, y, rot, sx, k, name, draw, post });
  const horn = partDraw("horn", P.horn.cls, P.horn.name);
  return [
    L("tail", at.tail, partDraw("tail", P.tail.cls, P.tail.name), 0, 1, K.tail, rooted(skin, [0, 0], 22, 0.06)),
    L("feet", [0, 0], (c) => drawLegs(c, look.body, seed)),
    L("back", at.back, partDraw("back", P.back.cls, P.back.name), 0, 1, K.back, rooted(skin, [0, 2], 26, 0.05)),
    L("ears", at.earL, (c) => drawEar(c, look.earsName, look.ears), -0.55, -1, K.ears, rooted(skin, [0, 2], 16, 0.12)),
    L("ear2", at.earR, (c) => drawEar(c, look.earsName, look.ears), 0.45, 1, K.ears, rooted(skin, [0, 2], 14)),
    L("body", [0, 0], (c) => drawBody(c, look.body, seed)),
    L("horn", at.horn, (c) => { horn(c); collar(c, skin, 13, 5.5); }, 0, 1, K.horn, rooted(skin, [0, 0], 16)),
    L("mouth", at.mouth, (c) => { c.save(); c.scale(1 / K.mouth, 1 / K.mouth); drawCheeks(c); c.restore(); partDraw("mouth", P.mouth.cls, P.mouth.name)(c); }, 0, 1, K.mouth),
    L("eyes", at.eyes, (c) => {
      for (const [x, y, k] of EYE_SPOTS) { c.save(); c.translate(x, y); c.scale(k, k * 1.04); drawEye(c, look.eyesName, look.eyes, skin); c.restore(); }
    }, 0, 1, K.eyes),
    // expressions: hidden layers over the eyes, shown by setMood()
    ...MOODS.map((m) => L(m, at.eyes, (c) => drawMood(c, m, skin), 0, 1, K.eyes)),
  ];
}

/* ---------- painted layers (cached) ---------- */

type PaintedLayer = { lit: HTMLCanvasElement; normal: HTMLCanvasElement; ox: number; oy: number; w: number; h: number };
const painted = new Map<string, PaintedLayer | null>();
const BOX = { x0: -110, y0: -110, x1: 110, y1: 80 }; // drawing area of any layer, in its own coords
// the drawings are already cel shaded: the bake only adds a gentle volume, so lines stay crisp
const BAKE: Partial<Record<PartName, BakeOpts>> = {
  eyes: { bevel: 2, depth: 0.25, gloss: 1.5, grain: 0, shadow: 0.12 },
  angry: { bevel: 2, depth: 0.25, grain: 0, shadow: 0 },
  sleepy: { bevel: 2, depth: 0.25, grain: 0, shadow: 0 },
  happy: { bevel: 1, depth: 0.1, grain: 0, shadow: 0 },
  hurt: { bevel: 1, depth: 0.1, grain: 0, shadow: 0 },
  mouth: { bevel: 2, depth: 0.25, gloss: 0.4, grain: 0, shadow: 0.08 },
  feet: { bevel: 4, depth: 0.45, gloss: 0.3, shadow: 0.12, grain: 0.5 },
  horn: { bevel: 4, depth: 0.45, gloss: 0.6, shadow: 0.24, grain: 0.5 },
  ears: { bevel: 4, depth: 0.45, gloss: 0.3, shadow: 0.15, grain: 0.5 },
  ear2: { bevel: 4, depth: 0.45, gloss: 0.3, shadow: 0.15, grain: 0.5 },
  body: { bevel: 16, depth: 0.26, gloss: 0.2, grain: 0.6, rim: 0.25 },
  back: { bevel: 5, depth: 0.45, gloss: 0.4, shadow: 0.2, grain: 0.5 },
  tail: { bevel: 5, depth: 0.45, gloss: 0.4, shadow: 0.2, grain: 0.5 },
};
/** The body's material per class: wet aquatic and chitin bugs are glossy, fur and down are matte and grainy. */
const MATERIAL: Partial<Record<CardClass, BakeOpts>> = {
  aquatic: { gloss: 0.7, grain: 0.3 },
  bug: { gloss: 0.9, grain: 0.25 },
  beast: { gloss: 0.1, grain: 1.1 },
  bird: { gloss: 0.12, grain: 1 },
  plant: { gloss: 0.55, grain: 0.4 },
  reptile: { gloss: 0.5, grain: 0.7 },
  dawn: { gloss: 0.45, grain: 0.35 },
  dusk: { gloss: 0.3, grain: 0.6 },
  mech: { gloss: 1, grain: 0.15 },
};

const lookKey = (look: Look) => hash(JSON.stringify(look)).toString(36);

/** One layer painted (shaded, normal-mapped) at `res` canvas pixels per unit. */
function paintLayer(look: Look, i: number, l: Layer, mirror: boolean, res: number): PaintedLayer | null {
  const key = `${lookKey(look)}:${i}:${mirror ? 1 : 0}:${res}`;
  if (painted.has(key)) return painted.get(key)!;
  const w = BOX.x1 - BOX.x0, h = BOX.y1 - BOX.y0;
  const { canvas, ctx } = makeCanvas(w, h, -BOX.x0, -BOX.y0, 1, res);
  l.draw(ctx);
  if (l.post) { ctx.save(); ctx.globalCompositeOperation = "source-atop"; l.post(ctx); ctx.restore(); }
  const box = alphaBox(canvas, Math.ceil(10 * res));
  let out: PaintedLayer | null = null;
  if (box) {
    const o = { ...(BAKE[l.name] ?? {}), ...(l.name === "body" ? MATERIAL[look.body] : {}) };
    // a layer drawn mirrored (sx < 0) inside a mirrored critter is lit from the unmirrored side
    const b = bake(crop(canvas, box), { ...o, bevel: (o.bevel ?? 5) * res, mirror: mirror !== l.sx < 0 });
    out = { lit: b.lit, normal: b.normal, ox: BOX.x0 + box.x / res, oy: BOX.y0 + box.y / res, w: box.w / res, h: box.h / res };
  }
  painted.set(key, out);
  return out;
}

export type CritterArt = {
  root: Phaser.GameObjects.Container;
  tail: Phaser.GameObjects.Image;
  body: Phaser.GameObjects.Container;
  parts: Partial<Record<PartName, Phaser.GameObjects.Image>>;
  imgs: Phaser.GameObjects.Image[];
};

/** The painted critter as sprites (one per layer, pivoted for the rig). `res` = texture pixels per unit. */
export function drawCritter(scene: Phaser.Scene, look: Look, facing: 1 | -1 = 1, res = 2): CritterArt {
  const parts: Partial<Record<PartName, Phaser.GameObjects.Image>> = {};
  const imgs: Phaser.GameObjects.Image[] = [];
  layers(look).forEach((l, i) => {
    const p = paintLayer(look, i, l, facing < 0, res);
    if (!p) return;
    const key = `crit2:${lookKey(look)}:${i}:${facing}:${res}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, p.lit)?.setDataSource(p.normal);
    const img = scene.add.image(l.x, l.y, key)
      .setOrigin(-p.ox / p.w, -p.oy / p.h)
      .setRotation(l.rot)
      .setScale((l.k * l.sx) / res, l.k / res);
    img.setData("sx", img.scaleX).setData("sy", img.scaleY);
    if (isMood(l.name)) img.setVisible(false);
    parts[l.name] = img;
    imgs.push(img);
  });
  const tail = parts.tail!;
  const body = scene.add.container(0, 0, imgs.filter((x) => x !== tail));
  const root = scene.add.container(0, 0, [tail, body]);
  root.setScale(facing, 1);
  return { root, tail, body, parts, imgs };
}

function place(ctx: CanvasRenderingContext2D, base: DOMMatrix, l: Layer, cx: number, cy: number, scale: number, facing: 1 | -1) {
  ctx.setTransform(base);
  ctx.translate(cx, cy);
  ctx.scale(scale * facing, scale);
  ctx.translate(l.x, l.y);
  ctx.rotate(l.rot);
  ctx.scale(l.k * l.sx, l.k);
}

/** The painted critter on a 2D context (menu preview): body center at (cx, cy). */
function paintPainted(ctx: CanvasRenderingContext2D, look: Look, cx: number, cy: number, scale: number, facing: 1 | -1, res: number, closed = false) {
  const base = ctx.getTransform();
  layers(look).forEach((l, i) => {
    if (isMood(l.name)) return;
    if (closed && l.name === "eyes") { place(ctx, base, l, cx, cy, scale, facing); drawMood(ctx, "closed", 0); return; }
    const p = paintLayer(look, i, l, facing < 0, res);
    if (!p) return;
    place(ctx, base, l, cx, cy, scale, facing);
    ctx.drawImage(p.lit, p.ox, p.oy, p.w, p.h);
  });
  ctx.setTransform(base);
}

/** Paints the critter (flat vector, no bake) on a 2D context: body center at (cx, cy). */
export function paintCritter(ctx: CanvasRenderingContext2D, _pen: Pen, look: Look, cx: number, cy: number, scale = 1, facing: 1 | -1 = 1) {
  const base = ctx.getTransform();
  for (const l of layers(look)) { if (isMood(l.name)) continue; place(ctx, base, l, cx, cy, scale, facing); l.draw(ctx); }
  ctx.setTransform(base);
}

/** The critter on a plain canvas (menu preview). */
export function critterCanvas(look: Look, w: number, h: number, scale = 1, facing: 1 | -1 = 1): HTMLCanvasElement {
  const { canvas, ctx, dpr } = makeCanvas(w, h);
  // the critter reaches further up (horn, back) and back (tail) than down and forward: center that box
  const cx = w / 2 + 12 * scale * facing, cy = h / 2 + 12 * scale, res = Math.min(3, Math.ceil(scale * dpr));
  paintPainted(ctx, look, cx, cy, scale, facing, res);
  blinking(canvas, () => { const c = makeCanvas(w, h); paintPainted(c.ctx, look, cx, cy, scale, facing, res, true); return c.canvas; });
  return canvas;
}

/** Menu previews blink now and then (the closed-eye frame is painted on the first blink). Stops once the canvas leaves the page. */
function blinking(canvas: HTMLCanvasElement, closedFrame: () => HTMLCanvasElement) {
  let open: HTMLCanvasElement | null = null, closed: HTMLCanvasElement | null = null, shown = false, waits = 0;
  const blit = (src: HTMLCanvasElement) => {
    const c = canvas.getContext("2d")!;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height); c.drawImage(src, 0, 0); c.restore();
  };
  const next = () => window.setTimeout(blink, 1800 + Math.random() * 3600);
  const blink = () => {
    if (!canvas.isConnected) { if (!shown && ++waits < 12) next(); return; } // not on the page yet: wait a while; removed: stop
    shown = true;
    if (!open) { open = document.createElement("canvas"); open.width = canvas.width; open.height = canvas.height; open.getContext("2d")!.drawImage(canvas, 0, 0); }
    closed ??= closedFrame();
    blit(closed);
    const twice = Math.random() < 0.25;
    window.setTimeout(() => {
      blit(open!);
      if (twice) window.setTimeout(() => { blit(closed!); window.setTimeout(() => blit(open!), 90); }, 110);
      next();
    }, 110);
  };
  next();
}

/** Middle of each card part on the body (projectile origins, card art framing). */
export const PART_CENTER: Record<Part, [number, number]> = { horn: [24, -60], mouth: [32, 6], back: [-18, -24], tail: [-60, 4] };

/** One card-giving part on its own, centered and enlarged on a w x h canvas (card illustration). */
export function partCanvas(part: Part, cls: CardClass, name: string, w: number, h: number, scale: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const [cx, cy] = PART_CENTER[part];
  const [ax, ay] = AT[part];
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.translate(ax - cx, ay - cy);
  ctx.scale(K[part], K[part]);
  partDraw(part, cls, name)(ctx);
  return canvas;
}

/** A class symbol on its own canvas (DOM use). */
export function classIconCanvas(cls: CardClass, size: number): HTMLCanvasElement {
  const { canvas, ctx, pen } = makeCanvas(size, size);
  pen.fillStyle(CLASS_COLOR[cls]); pen.fillCircle(size / 2, size / 2, size / 2);
  ctx.translate(size / 2, size / 2);
  drawClassIcon(pen, cls, size * 0.32);
  return canvas;
}

/** White class symbol, about 2r wide, centered at (0, 0). */
export function drawClassIcon(p: Pen, cls: CardClass, r = 10) {
  const k = r / 10;
  p.fillStyle(0xffffff, 1);
  switch (cls) {
    case "aquatic": p.fillPoints([P(0, -10 * k), P(7 * k, 2 * k), ...ellipse(0, 3 * k, 7 * k, 7 * k).filter((q) => q.y > 2 * k), P(-7 * k, 2 * k)]); break;
    case "beast": p.fillEllipse(0, 4 * k, 12 * k, 10 * k); for (const [x, y] of [[-6, -4], [-2, -8], [2, -8], [6, -4]] as const) p.fillCircle(x * k, y * k, 2.4 * k); break;
    case "bird": p.fillPoints(ellipse(0, 0, 4 * k, 10 * k, 0.6)); p.lineStyle(1.5 * k, 0xffffff); p.lineBetween(-6 * k, 8 * k, 5 * k, -7 * k); break;
    case "bug": p.fillEllipse(0, 2 * k, 12 * k, 15 * k); p.fillCircle(0, -7 * k, 3.5 * k); p.lineStyle(1.5 * k, 0xffffff); p.lineBetween(-2 * k, -9 * k, -6 * k, -12 * k); p.lineBetween(2 * k, -9 * k, 6 * k, -12 * k); break;
    case "plant": p.fillPoints(ellipse(0, 0, 5 * k, 10 * k, 0.7)); break;
    case "reptile": p.fillPoints([P(0, -10 * k), P(8 * k, 0), P(0, 10 * k), P(-8 * k, 0)]); break;
    // dawn = sun with rays, dusk = crescent moon, mech = gear
    case "dawn": // gold sun: white is too faint on dawn's pale blue
      p.fillStyle(0xf5a623, 1);
      p.fillCircle(0, 0, 4.5 * k);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); p.fillPoints([P(c * 6 * k - s * 1.6 * k, s * 6 * k + c * 1.6 * k), P(c * 10 * k, s * 10 * k), P(c * 6 * k + s * 1.6 * k, s * 6 * k - c * 1.6 * k)]); }
      break;
    case "dusk": p.fillCircle(0, 0, 9 * k); p.fillStyle(CLASS_COLOR.dusk, 1); p.fillCircle(4.5 * k, -3 * k, 7.5 * k); break;
    case "mech":
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.fillCircle(Math.cos(a) * 7.5 * k, Math.sin(a) * 7.5 * k, 2.2 * k); }
      p.fillCircle(0, 0, 7 * k); p.fillStyle(CLASS_COLOR.mech, 1); p.fillCircle(0, 0, 2.6 * k); p.fillStyle(0xffffff, 1);
      break;
    default: p.fillCircle(0, 0, 7 * k);
  }
}

/** Living idle: breathing body, the ears / back / horn following a beat late, tail wag and blinking. */
export function idle(scene: Phaser.Scene, art: CritterArt) {
  const delay = Math.random() * 600, beat = 900 + Math.random() * 160;
  const loop = (targets: object, props: object, lag: number, dur = beat) =>
    scene.tweens.add({ targets, ...props, duration: dur, yoyo: true, repeat: -1, ease: "Sine.inOut", delay: delay + lag });
  loop(art.body, { y: -4, scaleY: 1.03, scaleX: 0.985 }, 0);
  loop(art.tail, { angle: 12 }, 0, beat * 0.78);
  const { ears, ear2, back, horn, eyes } = art.parts;
  // angles are relative to each part's resting rotation
  if (ears) loop(ears, { angle: ears.angle - 8 }, beat * 0.22);
  if (ear2) loop(ear2, { angle: ear2.angle + 7 }, beat * 0.18);
  if (back) loop(back, { angle: back.angle - 3.5 }, beat * 0.3);
  if (horn) loop(horn, { angle: horn.angle + 3 }, beat * 0.26);
  if (eyes) {
    const sy = eyes.scaleY;
    const blink = () => {
      if (!eyes.active) return;
      const twice = Math.random() < 0.25;
      scene.tweens.add({ targets: eyes, scaleY: sy * 0.08, duration: 55, yoyo: true, repeat: twice ? 1 : 0, ease: "Quad.in" });
      scene.time.delayedCall(1800 + Math.random() * 3400, blink);
    };
    scene.time.delayedCall(600 + Math.random() * 2500, blink);
  }
}

/* ---------- expressions and follow-through ---------- */

function showMood(art: CritterArt, m: Mood | "idle") {
  for (const k of MOODS) art.parts[k]?.setVisible(k === m);
  art.parts.eyes?.setVisible(m !== "hurt" && m !== "happy");
}

/** A face for a moment (ms), then back to the resting face; without ms it stays until the next call. */
export function setMood(scene: Phaser.Scene, art: CritterArt, m: Mood | "idle", ms?: number) {
  const id = ((art.root.getData("moodId") as number | undefined) ?? 0) + 1;
  art.root.setData("moodId", id).setData("moodTemp", !!ms);
  showMood(art, m);
  if (!ms) { art.root.setData("baseMood", m); return; }
  scene.time.delayedCall(ms, () => {
    if (!art.root.active || art.root.getData("moodId") !== id) return;
    art.root.setData("moodTemp", false);
    showMood(art, (art.root.getData("baseMood") as Mood | "idle" | undefined) ?? "idle");
  });
}

/** The resting face (e.g. sleepy while scared or asleep); a passing face is not cut short. */
export function setBaseMood(art: CritterArt, m: Mood | "idle") {
  if (art.root.getData("baseMood") === m) return;
  art.root.setData("baseMood", m);
  if (!art.root.getData("moodTemp")) showMood(art, m);
}

/** Springy follow-through: ears, tail, horn and back wobble back into shape after a hop or a hit. */
export function jiggle(scene: Phaser.Scene, art: CritterArt, power = 1) {
  const { ears, ear2, horn, back } = art.parts;
  for (const [img, k] of [[ears, 0.78], [ear2, 0.8], [horn, 0.88], [back, 0.9], [art.tail, 0.82]] as const) {
    if (!img?.active) continue;
    const sx = img.getData("sx") as number, sy = img.getData("sy") as number;
    for (const tw of scene.tweens.getTweensOf(img)) if ((tw.data as unknown as { key: string }[]).some((d) => d.key === "scaleY")) tw.stop();
    const q = 1 - (1 - k) * power;
    img.setScale(sx * (2 - q), sy * q);
    scene.tweens.add({ targets: img, scaleX: sx, scaleY: sy, duration: 620, ease: "Elastic.out", easeParams: [1.1, 0.35] });
  }
}

/** Little steps while moving: the legs shuffle and the body bobs (ms total). */
export function walk(scene: Phaser.Scene, art: CritterArt, ms: number) {
  const feet = art.parts.feet;
  if (!feet?.active) return;
  const x0 = feet.x, steps = Math.max(2, Math.round(ms / 120));
  scene.tweens.add({ targets: feet, x: x0 + 3, duration: ms / steps / 2, yoyo: true, repeat: steps - 1, ease: "Sine.inOut", onComplete: () => feet.setX(x0) });
  scene.tweens.add({ targets: feet, angle: 4, duration: ms / steps / 2, yoyo: true, repeat: steps - 1, ease: "Sine.inOut", onComplete: () => feet.setAngle(0) });
}

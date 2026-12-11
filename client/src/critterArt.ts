// Original procedural critters: a round body plus 6 parts, each drawn in the style of its class.
// Facing right. Body center at (0, 0), about 100 x 80.
import Phaser from "phaser";
import type { CardClass, Part } from "@game/engine";
import { alphaBox, bake, crop, type BakeOpts } from "./paint";
import { makeCanvas, type Pen, type Pt } from "./pen";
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

export type PartName = "tail" | "feet" | "back" | "ears" | "body" | "horn" | "mouth" | "eyes";
/** A positioned layer. (px, py) = its pivot in its own drawing coords (ear base, tail root...). */
type Layer = { x: number; y: number; k: number; px: number; py: number; name: PartName; draw: (p: Pen) => void };

/** The critter as positioned layers (same for Phaser and canvas). */
function layers(look: Look): Layer[] {
  const v = (p: Part) => hash(look.parts[p].name) % 3;
  const bodyColor = CLASS_COLOR[look.body];
  const kEars = 0.85 + (hash(look.earsName ?? look.ears) % 3) * 0.15;
  const kEyes = 0.88 + (hash(look.eyesName ?? look.eyes) % 3) * 0.12;
  // scale k around the part's own center (px, py)
  const around = (px: number, py: number, k: number) => ({ x: px * (1 - k), y: py * (1 - k), k });
  return [
    { x: -40, y: 8, k: 1, px: 0, py: 0, name: "tail", draw: (p) => drawTail(p, look.parts.tail.cls, v("tail")) },
    { x: 0, y: 0, k: 1, px: 0, py: 34, name: "feet", draw: (p) => { p.fillStyle(shade(bodyColor, -0.35)); p.fillEllipse(-18, 36, 22, 12); p.fillEllipse(18, 36, 22, 12); } },
    { x: -6, y: -30, k: 1, px: -4, py: 4, name: "back", draw: (p) => drawBack(p, look.parts.back.cls, v("back")) },
    { ...around(-10, -32, kEars), px: -8, py: -28, name: "ears", draw: (p) => drawEars(p, look.ears) },
    { x: 0, y: 0, k: 1, px: 0, py: 20, name: "body", draw: (p) => { fill(p, bodyColor, ellipse(0, 0, 50, 40)); p.fillStyle(shade(bodyColor, 0.35)); p.fillEllipse(8, 14, 54, 30); } },
    { x: 0, y: 0, k: 1, px: 18, py: -34, name: "horn", draw: (p) => drawHorn(p, look.parts.horn.cls, v("horn")) },
    { x: 0, y: 0, k: 1, px: 38, py: 10, name: "mouth", draw: (p) => { drawMouth(p, look.parts.mouth.cls); p.fillStyle(0xff7d9c, 0.45); p.fillEllipse(30, 8, 12, 7); } },
    { ...around(26, -10, kEyes), px: 26, py: -10, name: "eyes", draw: (p) => drawEyes(p, look.eyes) },
  ];
}

/* ---------- painted layers (cached) ---------- */

type PaintedLayer = { lit: HTMLCanvasElement; normal: HTMLCanvasElement; ox: number; oy: number; w: number; h: number };
const painted = new Map<string, PaintedLayer | null>();
const BOX = { x0: -110, y0: -110, x1: 110, y1: 80 }; // drawing area of any layer, in its own coords
const BAKE: Partial<Record<PartName, BakeOpts>> = {
  eyes: { bevel: 3, depth: 0.5, gloss: 3, grain: 0, shadow: 0.15 },
  mouth: { bevel: 3, depth: 0.5, gloss: 0.6, grain: 0.5, shadow: 0.1 },
  feet: { bevel: 5, shadow: 0.15 },
  horn: { bevel: 5, gloss: 1.4, shadow: 0.25 },
  ears: { bevel: 7 },
  body: { bevel: 24, depth: 0.85 },
  back: { bevel: 10 },
  tail: { bevel: 9 },
};

const lookKey = (look: Look) => hash(JSON.stringify(look)).toString(36);

/** One layer painted (shaded, normal-mapped) at `res` canvas pixels per unit. */
function paintLayer(look: Look, i: number, l: Layer, mirror: boolean, res: number): PaintedLayer | null {
  const key = `${lookKey(look)}:${i}:${mirror ? 1 : 0}:${res}`;
  if (painted.has(key)) return painted.get(key)!;
  const w = BOX.x1 - BOX.x0, h = BOX.y1 - BOX.y0;
  const { canvas, pen } = makeCanvas(w, h, -BOX.x0, -BOX.y0, 1, res);
  l.draw(pen);
  const box = alphaBox(canvas, Math.ceil(12 * res));
  let out: PaintedLayer | null = null;
  if (box) {
    const o = BAKE[l.name] ?? {};
    const b = bake(crop(canvas, box), { ...o, bevel: (o.bevel ?? 9) * res, mirror });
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
    const key = `crit:${lookKey(look)}:${i}:${facing}:${res}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, p.lit)?.setDataSource(p.normal);
    const img = scene.add.image(l.x + l.px * l.k, l.y + l.py * l.k, key)
      .setOrigin((l.px - p.ox) / p.w, (l.py - p.oy) / p.h)
      .setScale(l.k / res);
    parts[l.name] = img;
    imgs.push(img);
  });
  const tail = parts.tail!;
  const body = scene.add.container(0, 0, imgs.filter((x) => x !== tail));
  const root = scene.add.container(0, 0, [tail, body]);
  root.setScale(facing, 1);
  return { root, tail, body, parts, imgs };
}

/** The painted critter on a 2D context (menu preview): body center at (cx, cy). */
function paintPainted(ctx: CanvasRenderingContext2D, look: Look, cx: number, cy: number, scale: number, facing: 1 | -1, res: number) {
  const base = ctx.getTransform();
  layers(look).forEach((l, i) => {
    const p = paintLayer(look, i, l, facing < 0, res);
    if (!p) return;
    ctx.setTransform(base);
    ctx.translate(cx, cy);
    ctx.scale(scale * facing, scale);
    ctx.translate(l.x, l.y);
    ctx.scale(l.k, l.k);
    ctx.drawImage(p.lit, p.ox, p.oy, p.w, p.h);
  });
  ctx.setTransform(base);
}

/** Paints the critter on a 2D context: body center at (cx, cy). */
export function paintCritter(ctx: CanvasRenderingContext2D, pen: Pen, look: Look, cx: number, cy: number, scale = 1, facing: 1 | -1 = 1) {
  const base = ctx.getTransform();
  for (const l of layers(look)) {
    ctx.setTransform(base);
    ctx.translate(cx, cy);
    ctx.scale(scale * facing, scale);
    ctx.translate(l.x, l.y);
    ctx.scale(l.k, l.k);
    l.draw(pen);
  }
  ctx.setTransform(base);
}

/** The critter on a plain canvas (menu preview). */
export function critterCanvas(look: Look, w: number, h: number, scale = 1, facing: 1 | -1 = 1): HTMLCanvasElement {
  const { canvas, ctx, dpr } = makeCanvas(w, h);
  paintPainted(ctx, look, w / 2, h / 2 + 6 * scale, scale, facing, Math.min(3, Math.ceil(scale * dpr)));
  return canvas;
}

export const PART_CENTER: Record<Part, [number, number]> = { horn: [20, -46], mouth: [44, 10], back: [-4, -12], tail: [-24, -6] };

/** One card-giving part on its own, centered and enlarged on a w x h canvas (card illustration). */
export function partCanvas(part: Part, cls: CardClass, name: string, w: number, h: number, scale: number): HTMLCanvasElement {
  const { canvas, ctx, pen } = makeCanvas(w, h);
  const [cx, cy] = PART_CENTER[part];
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  const v = hash(name) % 3;
  if (part === "horn") drawHorn(pen, cls, v);
  else if (part === "mouth") drawMouth(pen, cls);
  else if (part === "back") drawBack(pen, cls, v);
  else drawTail(pen, cls, v);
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
  const { ears, back, horn, eyes } = art.parts;
  if (ears) loop(ears, { angle: -7 }, beat * 0.22);
  if (back) loop(back, { angle: -3.5 }, beat * 0.3);
  if (horn) loop(horn, { angle: 3 }, beat * 0.26);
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

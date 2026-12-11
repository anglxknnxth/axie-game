// The critter body: one soft, chubby bean (head and body are the same round shape, the front a little taller),
// with tiny stubby legs peeking out underneath, a smooth matte finish, a soft pattern and a light class texture.
// Body frame: facing right, (0,0) about the middle, paws on the ground at y = GROUND. Five body types (how plump
// and how tall the front is), and every critter gets its own tint of its class color.
import { CLASS_COLOR } from "../theme";
import { circ, dark, ell, fill, ink, light, line, rgba, seeded, smooth, type C, type P, type Path } from "./ink";

export const BODY_TYPES = ["round", "chunky", "sleek", "fluffy", "belly"] as const;
export type BodyType = (typeof BODY_TYPES)[number];

/** Where the paws touch the ground (body frame). */
export const GROUND = 48;

/** Body proportions: half width, half height, how much taller the front is, how flat the underside is (lower = flatter),
 *  how much narrower the top is (a round, slightly pear-shaped body that sits heavy on the ground). */
type Bean = { cx: number; cy: number; rx: number; ry: number; lift: number; flat: number; taper: number; legW: number };
const BEANS: Record<BodyType, Bean> = {
  round: { cx: 4, cy: 4, rx: 47, ry: 43, lift: 0.1, flat: 0.6, taper: 0.12, legW: 8 },
  chunky: { cx: 4, cy: 4, rx: 50, ry: 43, lift: 0.06, flat: 0.5, taper: 0.08, legW: 9 },
  sleek: { cx: 4, cy: 4, rx: 48, ry: 40, lift: 0.16, flat: 0.7, taper: 0.14, legW: 7.5 },
  fluffy: { cx: 4, cy: 4, rx: 47, ry: 43, lift: 0.1, flat: 0.6, taper: 0.12, legW: 8 },
  belly: { cx: 4, cy: 4, rx: 47, ry: 45, lift: 0.08, flat: 0.45, taper: 0.16, legW: 8.5 },
};

/** Body type of a critter (seeded by its look). */
export function bodyType(seed: string): BodyType {
  const r = seeded(`type:${seed}`);
  return BODY_TYPES[Math.floor(r() * BODY_TYPES.length)]!;
}
const beanOf = (seed: string) => BEANS[bodyType(seed)];

/** The outline: a soft superellipse, taller toward the front and rounder-flatter underneath. */
function beanPoints(b: Bean, n = 18): P[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2, co = Math.cos(t), si = Math.sin(t);
    const x = b.cx + b.rx * Math.sign(co) * Math.abs(co) ** 0.92 * (si < 0 ? 1 - b.taper * -si : 1);
    const y = si < 0 ? b.cy - b.ry * (1 + b.lift * co) * Math.abs(si) ** 0.85 : b.cy + b.ry * 0.86 * Math.abs(si) ** b.flat;
    return [x, y] as P;
  });
}
const beanPath = (b: Bean): Path => smooth(beanPoints(b));

/** Top of the body at a given x (for placing parts on it). */
function topAt(b: Bean, x: number): number {
  const pts = beanPoints(b, 72).filter((p) => p[1] < b.cy);
  return pts.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1] * 0.97 + b.cy * 0.03;
}

/** Where each part grows from on this body (body frame). */
export function anchors(seed: string) {
  const b = beanOf(seed), X = (k: number) => b.cx + b.rx * k;
  return {
    horn: [X(0.22), topAt(b, X(0.22)) + 5] as const,
    earL: [X(-0.12), topAt(b, X(-0.12)) + 6] as const,
    earR: [X(0.58), topAt(b, X(0.58)) + 7] as const,
    back: [X(-0.42), topAt(b, X(-0.42)) + 6] as const,
    tail: [X(-1) + 7, b.cy - 2] as const,
    eyes: [X(0.4), b.cy - b.ry * 0.16] as const,
    mouth: [X(0.62), b.cy + b.ry * 0.3] as const,
  };
}

/** Small fur points along the top of the outline (fluffy bodies). */
function tufts(b: Bean): Path {
  return (c) => {
    const pts = beanPoints(b, 36).filter((p) => p[1] < b.cy - b.ry * 0.3);
    for (const [x, y] of pts.filter((_, i) => i % 2 === 0)) {
      const dx = x - b.cx, dy = y - b.cy, l = Math.hypot(dx, dy) || 1, nx = dx / l, ny = dy / l;
      c.moveTo(x - ny * 4 - nx, y + nx * 4 - ny); c.lineTo(x + nx * 6, y + ny * 6); c.lineTo(x + ny * 4 - nx, y - nx * 4 - ny); c.closePath();
    }
  };
}

/* ---------- color ---------- */

function toHsl(n: number): [number, number, number] {
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h: number, s: number, l: number): number {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const k = (v: number) => Math.round((v + m) * 255);
  return (k(r) << 16) | (k(g) << 8) | k(b);
}

export type BodyColors = { main: number; belly: number; mark: number };

/** Each critter's own tint of its class color (hue ±10°, lighter or deeper) and a second color for belly and markings. */
export function bodyColors(cls: string, seed: string): BodyColors {
  const base = CLASS_COLOR[cls as keyof typeof CLASS_COLOR] ?? 0xcccccc;
  const r = seeded(`color:${seed}`);
  const [h, s, l] = toHsl(base);
  const main = fromHsl((h + (r() * 20 - 10) + 360) % 360, Math.min(1, s * (0.85 + r() * 0.2)), Math.max(0.32, Math.min(0.76, l + (r() * 0.14 - 0.07))));
  const pick = r();
  // belly: a soft cream, a pale tint, or a gentle neighbor hue
  const belly = pick < 0.4 ? light(main, 0.5) : pick < 0.7 ? fromHsl((h + 28) % 360, s * 0.5, 0.84) : 0xfff1dc;
  const mark = r() < 0.5 ? dark(main, 0.2) : light(main, 0.22); // a deeper or a paler shade of its own color
  return { main, belly, mark };
}

/* ---------- drawing ---------- */

const PATTERNS = ["plain", "plain", "spots", "stripes", "mask", "saddle", "socks", "patch"] as const;
export type Pattern = (typeof PATTERNS)[number];
export const patternOf = (seed: string): Pattern => PATTERNS[Math.floor(seeded(`pat:${seed}`)() * PATTERNS.length)]!;

/** Soft-edged fill (blurred), clipped by the caller. */
function soft(c: C, path: Path, color: number, alpha: number, blurPx: number) {
  c.save(); c.filter = `blur(${blurPx}px)`; fill(c, path, color, alpha); c.restore();
}

export function drawBody(c: C, cls: string, seed: string) {
  const t = bodyType(seed), b = beanOf(seed), path = beanPath(b);
  const { main: col, belly, mark } = bodyColors(cls, seed);
  const r = seeded(seed), kind = patternOf(seed), outline = dark(col, 0.42);
  const X = (k: number) => b.cx + b.rx * k, Y = (k: number) => b.cy + b.ry * k;
  // silhouette: a medium outline in a deep shade of the body color (fluffy bodies get fur points on top)
  const shape: Path = t === "fluffy" ? (cc) => { path(cc); tufts(b)(cc); } : path;
  c.save(); c.lineJoin = "round";
  c.beginPath(); shape(c); c.lineWidth = 5.5; c.strokeStyle = rgba(outline); c.stroke();
  c.beginPath(); shape(c); c.fillStyle = rgba(col); c.fill();
  c.restore();
  c.save(); c.beginPath(); shape(c); c.clip();

  // smooth matte volume: lighter high on the front, deeper low at the back
  const g = c.createRadialGradient(X(0.15), Y(-0.55), b.rx * 0.1, X(0.05), Y(0.05), b.rx * 1.15);
  g.addColorStop(0, rgba(light(col, 0.16))); g.addColorStop(0.5, rgba(col)); g.addColorStop(1, rgba(dark(col, 0.16)));
  c.fillStyle = g; c.fillRect(-120, -100, 240, 200);
  // belly: a soft lighter patch low on the front
  soft(c, ell(X(0.28), Y(0.62), b.rx * 0.5, b.ry * 0.4), belly, 0.4, 4);
  // pattern
  if (kind === "saddle") soft(c, ell(X(-0.3), Y(-0.85), b.rx * 0.5, b.ry * 0.38, -0.15), mark, 0.7, 3);
  if (kind === "patch") soft(c, ell(X(-0.55), Y(-0.1), b.rx * 0.28, b.ry * 0.32, -0.3), mark, 0.7, 2.5);
  if (kind === "mask") soft(c, ell(X(0.5), Y(-0.2), b.rx * 0.42, b.ry * 0.3), mark, 0.6, 2.5);
  if (kind === "spots") for (let i = 0; i < 5; i++) soft(c, circ(X(-0.75 + r() * 0.9), Y(-0.7 + r() * 0.8), 3.5 + r() * 3.5), mark, 0.65, 1.2);
  if (kind === "stripes") for (let i = 0; i < 3; i++) {
    const x = X(-0.62 + i * 0.22);
    c.save(); c.filter = "blur(1.4px)"; c.beginPath();
    c.moveTo(x - 4, Y(-1.2)); c.quadraticCurveTo(x - 8, Y(-0.5), x - 2, Y(-0.1));
    c.lineTo(x + 5, Y(-0.12)); c.quadraticCurveTo(x + 1, Y(-0.55), x + 6, Y(-1.2));
    c.fillStyle = rgba(mark, 0.6); c.fill(); c.restore();
  }
  material(c, cls, col, b, r);
  // soft top light, a cool sky rim on the back, warm bounce from the ground underneath
  soft(c, ell(X(0.05), Y(-0.78), b.rx * 0.42, b.ry * 0.16, -0.12), 0xffffff, 0.12, 5);
  const ao = c.createLinearGradient(0, Y(0.35), 0, Y(1));
  ao.addColorStop(0, "rgba(20,10,30,0)"); ao.addColorStop(1, "rgba(20,10,30,0.22)");
  c.fillStyle = ao; c.fillRect(-120, Y(0.35), 240, 80);
  c.restore();
}

/** A light class texture: fur flicks, down, a wet sheen, chitin gloss, leaf veins or scale bumps (kept subtle: matte). */
function material(c: C, cls: string, col: number, b: Bean, r: () => number) {
  const ink2 = dark(col, 0.25), hi = light(col, 0.3), X = (k: number) => b.cx + b.rx * k, Y = (k: number) => b.cy + b.ry * k;
  switch (cls) {
    case "beast":
      for (let i = 0; i < 18; i++) { const x = X(-0.8 + r() * 1.5), y = Y(-0.8 + r() * 1.2), top = y < b.cy; line(c, [[x, y], [x + 2.5, y - 2.5], [x + 5, y - 1.5]], top ? hi : ink2, 1.1, true, 0.22); }
      break;
    case "bird":
      for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
        const x = X(0.3) + i * 8 + (row % 2) * 4, y = Y(0.15) + row * 7;
        c.save(); c.beginPath(); c.arc(x, y, 4, 0.1 * Math.PI, 0.9 * Math.PI); c.strokeStyle = rgba(ink2, 0.2); c.lineWidth = 1.1; c.stroke(); c.restore();
      }
      break;
    case "aquatic":
      c.save(); c.beginPath(); c.ellipse(X(0), Y(0), b.rx * 0.84, b.ry * 0.8, 0, Math.PI * 1.22, Math.PI * 1.42);
      c.lineWidth = 2.4; c.lineCap = "round"; c.strokeStyle = "rgba(255,255,255,0.55)"; c.stroke(); c.restore();
      for (let i = 0; i < 7; i++) fill(c, circ(X(-0.7 + r() * 1.1), Y(-0.5 + r() * 0.8), 0.9 + r() * 0.8), ink2, 0.3);
      break;
    case "bug":
      for (let i = 0; i < 3; i++) { c.save(); c.beginPath(); c.ellipse(X(-0.2 + i * 0.22), Y(0), 28, b.ry * 1.1, 0, Math.PI * 0.72, Math.PI * 1.28); c.lineWidth = 1.4; c.strokeStyle = rgba(ink2, 0.3); c.stroke(); c.restore(); }
      c.save(); c.beginPath(); c.ellipse(X(0), Y(0), b.rx * 0.8, b.ry * 0.76, 0, Math.PI * 1.18, Math.PI * 1.46);
      c.lineWidth = 3.4; c.lineCap = "round"; c.strokeStyle = "rgba(255,255,255,0.38)"; c.filter = "blur(0.8px)"; c.stroke(); c.restore();
      break;
    case "plant":
      line(c, [[X(-0.95), Y(0.1)], [X(-0.4), Y(-0.45)], [X(0.1), Y(-0.75)]], ink2, 1.3, true, 0.2);
      for (let i = 0; i < 4; i++) { const x = X(-0.7 + i * 0.16); line(c, [[x, Y(-0.3) - i * 3], [x + 6, Y(-0.8)]], ink2, 1, true, 0.16); }
      break;
    case "reptile":
      for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
        const x = X(-0.75) + i * 9 + (row % 2) * 4.5, y = topAt(b, X(-0.75) + i * 9) + 7 + row * 7;
        fill(c, circ(x, y, 2.4), ink2, 0.18); fill(c, circ(x - 0.6, y - 0.8, 1.3), hi, 0.3);
      }
      break;
    // secret classes: dawn = warm sunrise glow with sparkles, dusk = starry night specks, mech = panel seams and rivets
    case "dawn":
      soft(c, ell(X(0.1), Y(-0.55), b.rx * 0.6, b.ry * 0.3, -0.1), 0xffd27a, 0.35, 6);
      for (let i = 0; i < 6; i++) { const x = X(-0.7 + r() * 1.3), y = Y(-0.7 + r() * 0.9), s = 1.4 + r() * 1.4; fill(c, (cc) => { cc.moveTo(x, y - s * 2); cc.lineTo(x + s * 0.5, y); cc.lineTo(x, y + s * 2); cc.lineTo(x - s * 0.5, y); cc.closePath(); }, 0xffffff, 0.55); }
      break;
    case "dusk":
      soft(c, ell(X(0), Y(0.45), b.rx * 0.9, b.ry * 0.45), 0x1a1040, 0.18, 8);
      for (let i = 0; i < 12; i++) fill(c, circ(X(-0.8 + r() * 1.5), Y(-0.85 + r() * 1), 0.6 + r() * 0.9), 0xe8f4ff, 0.35 + r() * 0.35);
      break;
    case "mech":
      for (const k of [-0.35, 0.2]) { c.save(); c.beginPath(); c.ellipse(X(k), Y(0), 18, b.ry * 1.05, 0, Math.PI * 0.62, Math.PI * 1.38); c.lineWidth = 1.3; c.strokeStyle = rgba(ink2, 0.35); c.stroke(); c.restore(); }
      for (let i = 0; i < 6; i++) { const x = X(-0.65 + i * 0.25), y = topAt(b, x) + 6; fill(c, circ(x, y, 1.5), ink2, 0.3); fill(c, circ(x - 0.4, y - 0.5, 0.7), 0xffffff, 0.5); }
      c.save(); c.beginPath(); c.ellipse(X(0), Y(0), b.rx * 0.82, b.ry * 0.78, 0, Math.PI * 1.2, Math.PI * 1.45);
      c.lineWidth = 2.6; c.lineCap = "round"; c.strokeStyle = "rgba(255,255,255,0.5)"; c.stroke(); c.restore();
      break;
  }
}

/** Leg x positions (body frame) and near/far: tiny stubs under the body. */
export function legSpots(seed: string): [number, 0 | 1][] {
  const b = beanOf(seed), X = (k: number) => b.cx + b.rx * k;
  return [[X(-0.62), 1], [X(0.22), 1], [X(-0.42), 0], [X(0.45), 0]];
}

/** Four tiny stubby legs peeking out from under the body (the far pair darker and a little higher). */
export function drawLegs(c: C, cls: string, seed = "") {
  const { main: col, belly } = bodyColors(cls, seed), b = beanOf(seed), socks = patternOf(seed) === "socks";
  for (const [x, far] of legSpots(seed).sort((p, q) => q[1] - p[1])) {
    const w = b.legW * (far ? 0.9 : 1), g = GROUND - (far ? 3 : 0), k = far ? dark(col, 0.22) : col;
    const top = b.cy + b.ry * 0.4;
    const leg: Path = (cc) => { cc.moveTo(x - w, top); cc.lineTo(x - w * 0.95, g - 4); cc.quadraticCurveTo(x, g + 1, x + w * 0.95, g - 4); cc.lineTo(x + w, top); cc.closePath(); };
    ink(c, leg, socks ? (far ? dark(belly, 0.2) : belly) : k, { line: 3, lineCol: dark(col, 0.45), shadow: 0.3, light: 0.1 });
  }
}

/** Blush cheeks (in the mouth layer's frame). */
export function drawCheeks(c: C) {
  soft(c, ell(-20, -7, 6, 3.6), 0xff7d9c, 0.45, 1.6);
  soft(c, ell(16, -9, 4.5, 3), 0xff7d9c, 0.4, 1.6);
}

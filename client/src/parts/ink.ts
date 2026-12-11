// Drawing kit for critter parts: cartoon cel style. A shape is filled, gets a soft shade crescent at the
// bottom-right and a light crescent at the top-left (clipped to itself), then a thick outline in a dark
// shade of its own color. All parts use these so every critter reads as one style.
import { shade } from "../theme";

export type C = CanvasRenderingContext2D;
export type P = [number, number];
export type Path = (c: C) => void;

export const rgba = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;

export const LINE = 3.2;

/* ---------- paths (add to the current path) ---------- */

export const ell = (x: number, y: number, rx: number, ry: number, rot = 0): Path => (c) => { c.moveTo(x + Math.cos(rot) * rx, y + Math.sin(rot) * rx); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };
export const circ = (x: number, y: number, r: number): Path => ell(x, y, r, r);

/** Sharp polygon. */
export const poly = (pts: P[]): Path => (c) => { pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

/** Smooth closed curve through the points (quadratic through midpoints). */
export const smooth = (pts: P[]): Path => (c) => {
  const n = pts.length, m = (i: number): P => { const a = pts[i % n]!, b = pts[(i + 1) % n]!; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const s = m(n - 1);
  c.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) { const p = pts[i]!, q = m(i); c.quadraticCurveTo(p[0], p[1], q[0], q[1]); }
  c.closePath();
};

/** Mixed: points marked sharp (third value 1) stay corners, the rest are smoothed. */
export const shapeOf = (pts: [number, number, number?][]): Path => (c) => {
  const n = pts.length, P2 = (i: number) => pts[((i % n) + n) % n]!;
  const mid = (i: number): P => [(P2(i)[0] + P2(i + 1)[0]) / 2, (P2(i)[1] + P2(i + 1)[1]) / 2];
  const start = P2(0)[2] ? [P2(0)[0], P2(0)[1]] : mid(-1);
  c.moveTo(start[0]!, start[1]!);
  for (let i = 0; i < n; i++) {
    const p = P2(i);
    if (p[2]) { c.lineTo(p[0], p[1]); continue; }
    const q = P2(i + 1)[2] ? [P2(i + 1)[0], P2(i + 1)[1]] : mid(i);
    c.quadraticCurveTo(p[0], p[1], q[0]!, q[1]!);
  }
  c.closePath();
};

/** Leaf / petal: pointed both ends (or rounded base), from (x,y) along angle `a`. */
export const leaf = (x: number, y: number, len: number, w: number, a: number, round = false): Path => (c) => {
  const cos = Math.cos(a), sin = Math.sin(a), T = (u: number, v: number): P => [x + u * cos - v * sin, y + u * sin + v * cos];
  const s = T(0, 0), e = T(len, 0);
  c.moveTo(s[0], s[1]);
  const a1 = T(len * 0.3, -w * (round ? 1.1 : 1)), a2 = T(len * 0.75, -w * 0.9), b1 = T(len * 0.75, w * 0.9), b2 = T(len * 0.3, w * (round ? 1.1 : 1));
  c.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], e[0], e[1]);
  c.bezierCurveTo(b1[0], b1[1], b2[0], b2[1], s[0], s[1]);
  c.closePath();
};

/** Spike / cone from a base of width w at (x,y), pointing at angle a, slightly curved by `bend`. */
export const spike = (x: number, y: number, len: number, w: number, a: number, bend = 0): Path => (c) => {
  const cos = Math.cos(a), sin = Math.sin(a), T = (u: number, v: number): P => [x + u * cos - v * sin, y + u * sin + v * cos];
  const l = T(0, -w / 2), r = T(0, w / 2), tip = T(len, bend * len), m1 = T(len * 0.55, -w * 0.32 + bend * len * 0.5), m2 = T(len * 0.55, w * 0.32 + bend * len * 0.5);
  c.moveTo(l[0], l[1]);
  c.quadraticCurveTo(m1[0], m1[1], tip[0], tip[1]);
  c.quadraticCurveTo(m2[0], m2[1], r[0], r[1]);
  c.closePath();
};

/** Star with n points. */
export const star = (x: number, y: number, r: number, n = 5, inner = 0.48, rot = -Math.PI / 2): Path => (c) => {
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * inner : r; i ? c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath();
};

export const rect = (x: number, y: number, w: number, h: number, r = 4): Path => (c) => { c.roundRect(x, y, w, h, r); };

/* ---------- painting ---------- */

export type InkOpts = { line?: number; lineCol?: number; shadow?: number; light?: number; flat?: boolean; alpha?: number };

/** Filled cel-shaded shape with outline. */
export function ink(c: C, path: Path, fill: number, o: InkOpts = {}) {
  c.save();
  c.globalAlpha = o.alpha ?? 1;
  c.beginPath(); path(c);
  c.fillStyle = rgba(fill); c.fill();
  if (!o.flat) {
    // shade crescent (bottom-right) and light crescent (top-left)
    c.save();
    c.beginPath(); path(c); c.clip();
    c.beginPath(); c.rect(-400, -400, 800, 800);
    c.translate(-2.2, -3.6); path(c);
    c.fillStyle = rgba(shade(fill, -0.2), o.shadow ?? 0.55); c.fill("evenodd");
    c.restore();
    c.save();
    c.beginPath(); path(c); c.clip();
    c.beginPath(); c.rect(-400, -400, 800, 800);
    c.translate(1.6, 2.4); path(c);
    c.fillStyle = rgba(0xffffff, o.light ?? 0.32); c.fill("evenodd");
    c.restore();
  }
  if ((o.line ?? LINE) > 0) {
    c.beginPath(); path(c);
    c.lineWidth = o.line ?? LINE; c.lineJoin = "round"; c.lineCap = "round";
    c.strokeStyle = rgba(o.lineCol ?? shade(fill, -0.55)); c.stroke();
  }
  c.restore();
}

/** Plain fill, no outline (patterns, inner patches). */
export function fill(c: C, path: Path, color: number, alpha = 1) {
  c.save(); c.beginPath(); path(c); c.fillStyle = rgba(color, alpha); c.fill(); c.restore();
}

/** An open stroke through points (smooth when `curve`). */
export function line(c: C, pts: P[], color: number, w = 2, curve = true, alpha = 1) {
  c.save();
  c.beginPath();
  c.moveTo(pts[0]![0], pts[0]![1]);
  if (curve && pts.length > 2) {
    for (let i = 1; i < pts.length - 1; i++) { const p = pts[i]!, q = pts[i + 1]!; c.quadraticCurveTo(p[0], p[1], i === pts.length - 2 ? q[0] : (p[0] + q[0]) / 2, i === pts.length - 2 ? q[1] : (p[1] + q[1]) / 2); }
  } else for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  c.lineWidth = w; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = rgba(color, alpha); c.stroke();
  c.restore();
}

/** Run a drawing clipped to a path (patterns inside a shape). */
export function inside(c: C, path: Path, draw: () => void) {
  c.save(); c.beginPath(); path(c); c.clip(); draw(); c.restore();
}

/** Small white shine dot(s). */
export function shine(c: C, x: number, y: number, r = 2.6, alpha = 0.85) {
  fill(c, circ(x, y, r), 0xffffff, alpha);
}

/** Rotate/translate helper for drawing a sub-part at an angle. */
export function at(c: C, x: number, y: number, a: number, draw: () => void, sx = 1, sy = sx) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(sx, sy); draw(); c.restore();
}

export const dark = (n: number, k = 0.3) => shade(n, -k);
export const light = (n: number, k = 0.3) => shade(n, k);

/** Seeded random from a string (stable per part). */
export function seeded(s: string) {
  let h = [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export type PartDraw = (c: C) => void;
export type ClassParts = { horn: Record<string, PartDraw>; back: Record<string, PartDraw>; tail: Record<string, PartDraw>; mouth: Record<string, PartDraw> };

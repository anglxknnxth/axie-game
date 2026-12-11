// Turns a flat vector drawing into a "painted" sprite: soft volume from a height map (blurred alpha),
// a top-left key light, a cool rim light, a small specular glint, fine grain and a soft drop shadow.
// The same height map gives a normal map, so Phaser's Light2D lights (projectiles, impacts) shade it too.

export type Baked = {
  lit: HTMLCanvasElement;    // color, already lit by the scene's key light
  normal: HTMLCanvasElement; // tangent-space normal map (for Light2D)
};

export type BakeOpts = {
  bevel?: number;   // softness of the volume, in canvas pixels (default 8)
  depth?: number;   // how round it looks (default 1)
  gloss?: number;   // specular strength (default 1)
  grain?: number;   // grain strength (default 1)
  shadow?: number;  // drop shadow alpha (default 0.22)
  rim?: number;     // cool rim light strength (default 1)
  mirror?: boolean; // the sprite is shown flipped in x: light it from the other side
};

/** Separable box blur, `passes` times (3 = close to gaussian). */
export function blur(src: Float32Array, w: number, h: number, r: number, passes = 3): Float32Array {
  let a = Float32Array.from(src);
  const b = new Float32Array(a.length);
  const R = Math.max(1, Math.round(r));
  const inv = 1 / (R * 2 + 1);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) { // horizontal: a -> b
      const row = y * w;
      let s = 0;
      for (let x = -R; x <= R; x++) s += a[row + Math.min(w - 1, Math.max(0, x))]!;
      for (let x = 0; x < w; x++) {
        b[row + x] = s * inv;
        s += a[row + Math.min(w - 1, x + R + 1)]! - a[row + Math.max(0, x - R)]!;
      }
    }
    for (let x = 0; x < w; x++) { // vertical: b -> a
      let s = 0;
      for (let y = -R; y <= R; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x]!;
      for (let y = 0; y < h; y++) {
        a[y * w + x] = s * inv;
        s += b[Math.min(h - 1, y + R + 1) * w + x]! - b[Math.max(0, y - R) * w + x]!;
      }
    }
  }
  return a;
}

const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);

/** Light direction in normal-map space (x right, y up, z toward the viewer). */
function dir(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/** Bakes a flat drawing (any canvas) into lit color + normal map, same size. */
export function bake(flat: HTMLCanvasElement, o: BakeOpts = {}): Baked {
  const w = flat.width, h = flat.height;
  const src = flat.getContext("2d")!.getImageData(0, 0, w, h);
  const d = src.data, n = w * h;
  const A = new Float32Array(n), Lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    A[i] = d[i * 4 + 3]! / 255;
    Lum[i] = (d[i * 4]! * 0.299 + d[i * 4 + 1]! * 0.587 + d[i * 4 + 2]! * 0.114) / 255;
  }
  const bevel = o.bevel ?? 8;
  const soft = blur(A, w, h, bevel / 3);
  const fine = blur(A, w, h, Math.max(1, bevel / 8), 2);
  // height: broad dome + a little crisp edge roll-off + darker ink sits lower (outlines read as grooves)
  const H = new Float32Array(n);
  for (let i = 0; i < n; i++) H[i] = (soft[i]! * 0.78 + fine[i]! * 0.22) * A[i]! + Lum[i]! * A[i]! * 0.05;

  const S = (o.depth ?? 1) * bevel * 0.75;
  const mx = o.mirror ? -1 : 1;
  const L = dir(-0.5 * mx, 0.62, 0.6);          // warm key light, top-left on screen
  const Rim = dir(0.75 * mx, 0.35, 0.1);        // cool back light, top-right
  const Hv = dir(L[0], L[1], L[2] + 1);         // half vector for the glint
  const gloss = (o.gloss ?? 1) * 0.1, grain = (o.grain ?? 1) * 0.02;
  const shadowA = o.shadow ?? 0.22;
  const sx = Math.round(bevel * 0.35 * mx), sy = Math.round(bevel * 0.5);

  const lit = document.createElement("canvas"); lit.width = w; lit.height = h;
  const nrm = document.createElement("canvas"); nrm.width = w; nrm.height = h;
  const outC = lit.getContext("2d")!.createImageData(w, h), outN = nrm.getContext("2d")!.createImageData(w, h);
  const C = outC.data, N = outN.data;
  let seed = 1234567;
  const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, p = i * 4;
      const a = A[i]!;
      // normal from the height map (image y points down, normal-map y points up)
      const hl = H[x > 0 ? i - 1 : i]!, hr = H[x < w - 1 ? i + 1 : i]!;
      const hu = H[y > 0 ? i - w : i]!, hd = H[y < h - 1 ? i + w : i]!;
      let nx = -(hr - hl) * S, ny = (hd - hu) * S, nz = 1;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      N[p] = Math.round((nx * mx * 0.5 + 0.5) * 255);
      N[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      N[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      N[p + 3] = 255;

      // drop shadow from this layer onto what is under it
      const qx = x - sx, qy = y - sy;
      const sh = qx >= 0 && qy >= 0 && qx < w && qy < h ? soft[qy * w + qx]! * shadowA : 0;
      if (a <= 0.003) {
        C[p] = 20; C[p + 1] = 12; C[p + 2] = 30; C[p + 3] = Math.round(sh * 255);
        continue;
      }
      const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      const shade = clamp(0.7 + 0.3 * (diff / L[2]), 0.66, 1.12);
      const ao = 0.92 + 0.08 * clamp(soft[i]! * 1.6);
      const rim = Math.pow(1 - nz, 2) * Math.max(0, nx * Rim[0] + ny * Rim[1]) * 0.22 * (o.rim ?? 1);
      const spec = Math.pow(Math.max(0, nx * Hv[0] + ny * Hv[1] + nz * Hv[2]), 12) * gloss;
      const g = 1 + (rand() - 0.5) * grain;
      const k = shade * ao * g;
      let r = (d[p]! / 255) * k + spec + rim * 0.55;
      let gg = (d[p + 1]! / 255) * k + spec + rim * 0.75;
      let b = (d[p + 2]! / 255) * k + spec + rim * 1.0;
      // shadow under the shape's soft edge: blend premultiplied
      const outA = a + sh * (1 - a);
      const f = a / outA;
      r = r * f + (20 / 255) * (1 - f); gg = gg * f + (12 / 255) * (1 - f); b = b * f + (30 / 255) * (1 - f);
      C[p] = Math.round(clamp(r) * 255); C[p + 1] = Math.round(clamp(gg) * 255); C[p + 2] = Math.round(clamp(b) * 255);
      C[p + 3] = Math.round(outA * 255);
    }
  }
  lit.getContext("2d")!.putImageData(outC, 0, 0);
  nrm.getContext("2d")!.putImageData(outN, 0, 0);
  return { lit, normal: nrm };
}

/** Bounding box of non-transparent pixels, padded; null when empty. */
export function alphaBox(c: HTMLCanvasElement, pad: number) {
  const { width: w, height: h } = c;
  const d = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3]! > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Copies a region of a canvas into a new canvas. */
export function crop(c: HTMLCanvasElement, b: { x: number; y: number; w: number; h: number }) {
  const out = document.createElement("canvas");
  out.width = b.w; out.height = b.h;
  out.getContext("2d")!.drawImage(c, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  return out;
}

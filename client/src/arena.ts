// The arena: a cracked stone platform on a sunny dune, hazy turquoise ruins far behind and blurred ruins
// in the foreground. Bright, high-key cartoon lighting. Painted on canvas in depth layers with
// drifting clouds, floating dust and soft light spots. The platform has a normal map so the dynamic
// lights (lighting.ts) reach the floor. Original drawing.
import Phaser from "phaser";
import { blur } from "./paint";

const W = 1280, H = 720, M = 60;            // board size and the margin painted around it (camera moves)
const CW = W + M * 2, CH = H + M * 2;
const RES = 1.5;                            // canvas pixels per board pixel (sharp when the camera zooms)
const BACK = 272, FRONT = 516, LIP = 30;    // platform back edge, front edge, height of its front face

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];

function layerCanvas() {
  const c = document.createElement("canvas");
  c.width = Math.round(CW * RES); c.height = Math.round(CH * RES);
  const ctx = c.getContext("2d")!;
  ctx.setTransform(RES, 0, 0, RES, M * RES, M * RES); // board coords; (0,0) = top-left of the 1280x720 board
  return { c, ctx };
}

/** Seeded random so the arena is the same every battle. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const backEdge = (x: number) => BACK + Math.sin(x * 0.011) * 3 + Math.sin(x * 0.037) * 1.5;
const frontEdge = (x: number) => FRONT + Math.sin(x * 0.008 + 1) * 4 + Math.sin(x * 0.029) * 2;

function poly(ctx: Ctx, pts: Pt[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Flat cartoon cumulus: white puffs, a cool shaded underside. */
function cumulus(ctx: Ctx, x: number, y: number, w: number, r: () => number, shade = "#cdeef4") {
  const puffs: [number, number, number][] = [];
  const n = Math.max(4, Math.round(w / 34));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), rad = (0.35 + Math.sin(t * Math.PI) * 0.65) * w * 0.2 * (0.8 + r() * 0.4);
    puffs.push([x - w / 2 + t * w, y - rad * 0.55, rad]);
  }
  ctx.fillStyle = shade;
  for (const [px, py, rad] of puffs) { ctx.beginPath(); ctx.arc(px, py + rad * 0.18, rad, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#ffffff";
  for (const [px, py, rad] of puffs) { ctx.beginPath(); ctx.arc(px - rad * 0.08, py - rad * 0.06, rad * 0.9, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = shade; ctx.fillRect(x - w / 2 - 10, y - 2, w + 20, 6); // flat base
}

/* ---------- painters ---------- */

function paintSky(ctx: Ctx) {
  const g = ctx.createLinearGradient(0, -M, 0, 250);
  g.addColorStop(0, "#1aa9d2"); g.addColorStop(0.5, "#3cc6e2"); g.addColorStop(1, "#b9f2f2");
  ctx.fillStyle = g; ctx.fillRect(-M, -M, CW, 330);
  // soft bright patch where the sun is (top right, off screen)
  const s = ctx.createRadialGradient(1100, -40, 0, 1100, -40, 520);
  s.addColorStop(0, "rgba(255,255,240,0.55)"); s.addColorStop(1, "rgba(255,255,240,0)");
  ctx.fillStyle = s; ctx.fillRect(-M, -M, CW, 330);
  // cloud bank on the horizon
  const r = rng(5);
  for (const [x, w] of [[60, 260], [330, 200], [560, 300], [860, 240], [1120, 320], [1320, 200]] as const) cumulus(ctx, x, 214, w, r, "#c6eaf2");
}

/** A broken arch: two pillars and a curved top that has fallen on one side. */
function arch(ctx: Ctx, x: number, base: number, w: number, h: number, broken: number) {
  const pw = w * 0.16;
  ctx.fillRect(x - w / 2, base - h, pw, h);
  ctx.fillRect(x + w / 2 - pw, base - h * (1 - broken * 0.5), pw, h * (1 - broken * 0.5));
  ctx.beginPath();
  ctx.arc(x, base - h, w / 2, Math.PI, Math.PI + Math.PI * (1 - broken));
  ctx.arc(x, base - h, w / 2 - pw, Math.PI + Math.PI * (1 - broken), Math.PI, true);
  ctx.closePath(); ctx.fill();
}

function paintFar(ctx: Ctx) {
  const r = rng(17);
  ctx.save();
  ctx.filter = "blur(0.8px)";
  // far mesas
  ctx.fillStyle = "#8fdbe6";
  poly(ctx, [[-M, 230], [-M, 150], [60, 140], [120, 158], [200, 150], [260, 230]]); ctx.fill();
  poly(ctx, [[980, 230], [1040, 156], [1150, 146], [1250, 160], [W + M, 150], [W + M, 230]]); ctx.fill();
  // ruins in haze
  ctx.fillStyle = "#4fbccc";
  arch(ctx, 190, 232, 190, 120, 0.35);
  arch(ctx, 1090, 232, 220, 150, 0.15);
  // central ring gate (original design): a ring of blocks, broken at the top right
  const cx = 640, cy = 150;
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 0.85 + (i / 14) * Math.PI * 1.65;
    if (i === 11 || i === 12) continue; // the missing blocks
    ctx.save(); ctx.translate(cx + Math.cos(a) * 82, cy + Math.sin(a) * 82); ctx.rotate(a);
    ctx.fillRect(-12, -15, 24, 30); ctx.restore();
  }
  ctx.fillRect(cx - 120, 196, 240, 40);   // its base
  ctx.fillRect(cx - 104, 150, 22, 50); ctx.fillRect(cx + 82, 150, 22, 50);
  // pillars and stubs
  for (const [x, h, w] of [[380, 96, 26], [440, 60, 22], [860, 110, 28], [920, 70, 24], [40, 70, 22], [1230, 90, 26]] as const) {
    ctx.fillRect(x - w / 2, 232 - h, w, h);
    ctx.fillRect(x - w / 2 - 4, 232 - h - 8, w + 8, 10);
  }
  ctx.restore();
  // lit tops (crisp, catches the sun)
  ctx.fillStyle = "rgba(200,245,245,0.7)";
  for (const [x, h, w] of [[380, 96, 26], [860, 110, 28], [1230, 90, 26]] as const) ctx.fillRect(x - w / 2 - 4, 232 - h - 8, w + 8, 3);
  // haze where the ruins meet the dunes
  const hz = ctx.createLinearGradient(0, 196, 0, 236);
  hz.addColorStop(0, "rgba(200,244,244,0)"); hz.addColorStop(1, "rgba(200,244,244,0.5)");
  ctx.fillStyle = hz; ctx.fillRect(-M, 196, CW, 40);
  void r;
}

function grassTuft(ctx: Ctx, x: number, y: number, s: number, r: () => number) {
  const blades = 6 + Math.floor(r() * 5);
  for (let i = 0; i < blades; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.4, len = (10 + r() * 14) * s;
    const bx = x + (r() - 0.5) * 12 * s;
    ctx.strokeStyle = i % 3 === 0 ? "#5fa83a" : i % 3 === 1 ? "#8ccf4f" : "#b4e070";
    ctx.lineWidth = 2.6 * s; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx + Math.cos(a) * len * 0.5 + 3 * s, y + Math.sin(a) * len * 0.6, bx + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

/** A half-buried column drum (cylinder with flutes). */
function drum(ctx: Ctx, x: number, y: number, w: number, h: number, tilt: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, "#f1ecdd"); g.addColorStop(0.5, "#dcd4bf"); g.addColorStop(1, "#b7ad95");
  ctx.fillStyle = g; ctx.fillRect(-w / 2, -h, w, h);
  ctx.strokeStyle = "rgba(140,128,105,0.6)"; ctx.lineWidth = 1.5;
  for (let i = 1; i < 5; i++) { const fx = -w / 2 + (i * w) / 5; ctx.beginPath(); ctx.moveTo(fx, -h + 4); ctx.lineTo(fx, 0); ctx.stroke(); }
  ctx.fillStyle = "#f7f3e8"; ctx.beginPath(); ctx.ellipse(0, -h, w / 2, w * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(140,128,105,0.7)"; ctx.stroke();
  ctx.restore();
}

/** A tumbled stone block with a carved spiral. */
function carvedBlock(ctx: Ctx, x: number, y: number, s: number, tilt: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(s, s);
  ctx.fillStyle = "#c9c0a8"; poly(ctx, [[-30, 0], [-26, -44], [28, -48], [32, 0]]); ctx.fill();
  ctx.fillStyle = "#e8e2d0"; poly(ctx, [[-26, -44], [-18, -54], [36, -56], [28, -48]]); ctx.fill();
  ctx.fillStyle = "#a99f86"; poly(ctx, [[28, -48], [36, -56], [38, -6], [32, 0]]); ctx.fill();
  ctx.strokeStyle = "rgba(120,108,85,0.8)"; ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let t = 0; t < Math.PI * 4.2; t += 0.2) { const rr = 2 + t * 1.25; const px = 1 + Math.cos(t) * rr, py = -24 + Math.sin(t) * rr; t ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.stroke();
  ctx.restore();
}

function paintDunes(ctx: Ctx) {
  const r = rng(29);
  // back dune
  const g1 = ctx.createLinearGradient(0, 196, 0, 260);
  g1.addColorStop(0, "#fbe796"); g1.addColorStop(1, "#efcf6a");
  ctx.fillStyle = g1;
  ctx.beginPath(); ctx.moveTo(-M, 300);
  for (let x = -M; x <= W + M; x += 10) ctx.lineTo(x, 222 + Math.sin(x * 0.006 + 0.5) * 10 + Math.sin(x * 0.019) * 4);
  ctx.lineTo(W + M, 300); ctx.closePath(); ctx.fill();
  // ridge highlight
  ctx.strokeStyle = "rgba(255,250,215,0.9)"; ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = -M; x <= W + M; x += 10) { const y = 222 + Math.sin(x * 0.006 + 0.5) * 10 + Math.sin(x * 0.019) * 4; x === -M ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
  ctx.stroke();
  // front dune (meets the platform)
  const g2 = ctx.createLinearGradient(0, 236, 0, BACK + 20);
  g2.addColorStop(0, "#fde69a"); g2.addColorStop(1, "#f2d27a");
  ctx.fillStyle = g2;
  ctx.beginPath(); ctx.moveTo(-M, BACK + 30);
  for (let x = -M; x <= W + M; x += 10) ctx.lineTo(x, 246 + Math.sin(x * 0.009 + 2) * 9 + Math.sin(x * 0.031) * 3);
  ctx.lineTo(W + M, BACK + 30); ctx.closePath(); ctx.fill();
  // wind ripples
  ctx.strokeStyle = "rgba(220,180,90,0.45)"; ctx.lineWidth = 1.4;
  for (let i = 0; i < 26; i++) {
    const x = r() * CW - M, y = 236 + r() * 34, w = 30 + r() * 60;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 3, x + w, y); ctx.stroke();
  }
  // props half in the sand (original): column drums, a carved block, a fallen pillar
  drum(ctx, 300, 262, 46, 40, -0.08);
  drum(ctx, 352, 258, 30, 20, 0.12);
  carvedBlock(ctx, 1000, 262, 0.9, 0.06);
  ctx.save(); ctx.translate(120, 256); ctx.rotate(-0.05);
  const pg = ctx.createLinearGradient(0, -18, 0, 0); pg.addColorStop(0, "#efe9d8"); pg.addColorStop(1, "#bdb39a");
  ctx.fillStyle = pg; ctx.fillRect(-70, -18, 140, 18); ctx.restore();
  // grass tufts along the dunes
  for (const [x, y, sc] of [[40, 254, 1], [210, 250, 0.8], [270, 262, 1.1], [420, 252, 0.9], [560, 246, 0.7], [700, 250, 0.8], [780, 256, 1], [940, 258, 0.9], [1060, 262, 1.1], [1150, 250, 0.8], [1250, 256, 1]] as const) grassTuft(ctx, x, y, sc, r);
}

/** The stone platform (color) and its height map (for the normal map). */
function paintFloor(ctx: Ctx, hctx: Ctx, spots: { x: number; y: number }[]) {
  const r = rng(41);
  hctx.fillStyle = "#000"; hctx.fillRect(-M, -M, CW, CH);
  // under-everything (seen below the lip, covered by the foreground layer)
  const deep = ctx.createLinearGradient(0, FRONT, 0, H + M);
  deep.addColorStop(0, "#3f7782"); deep.addColorStop(1, "#1d3a44");
  ctx.fillStyle = deep; ctx.fillRect(-M, FRONT, CW, H + M - FRONT);
  // grass fringe behind the back edge
  for (let x = -M; x < W + M; x += 22 + r() * 30) grassTuft(ctx, x, backEdge(x) + 2, 0.7 + r() * 0.4, r);

  // slabs: rows in perspective, irregular joints, jittered corners
  const rows = [BACK, 304, 344, 392, 450, FRONT];
  const jitter = (v: number, k: number) => v + (r() - 0.5) * k;
  const top: Pt[][] = [];
  for (let ri = 0; ri < rows.length - 1; ri++) {
    const y0 = rows[ri]!, y1 = rows[ri + 1]!, depthK = (y0 - BACK) / (FRONT - BACK);
    const avgW = 150 + depthK * 130;
    let x = -M - r() * avgW;
    while (x < W + M) {
      const w = avgW * (0.7 + r() * 0.7);
      const ya = ri === 0 ? backEdge(x) : y0, yb = ri === 0 ? backEdge(x + w) : y0;
      const yc = ri === rows.length - 2 ? frontEdge(x + w) : y1, yd = ri === rows.length - 2 ? frontEdge(x) : y1;
      const g = 3 + depthK * 3; // joint width
      top.push([[jitter(x + g, 4), ya + g * 0.6], [jitter(x + w - g, 4), yb + g * 0.6], [jitter(x + w - g, 4), yc - g * 0.6], [jitter(x + g, 4), yd - g * 0.6]]);
      x += w;
    }
  }
  // joints = darker base under the slabs
  ctx.fillStyle = "#b9b09b";
  poly(ctx, [[-M, backEdge(-M)], ...Array.from({ length: 30 }, (_, i): Pt => { const x = -M + (i / 29) * CW; return [x, backEdge(x)]; }), [W + M, frontEdge(W + M)],
    ...Array.from({ length: 30 }, (_, i): Pt => { const x = W + M - (i / 29) * CW; return [x, frontEdge(x)]; })]);
  ctx.fill();
  for (const s of top) {
    const ys = s.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const v = (r() - 0.5) * 10;
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, `rgb(${232 + v},${227 + v},${213 + v})`);
    g.addColorStop(1, `rgb(${219 + v},${212 + v},${195 + v})`);
    ctx.fillStyle = g; poly(ctx, s); ctx.fill();
    // a bright top edge, a soft darker bottom edge (bevel)
    ctx.strokeStyle = "rgba(255,253,244,0.75)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(s[0]![0] + 2, s[0]![1] + 1); ctx.lineTo(s[1]![0] - 2, s[1]![1] + 1); ctx.stroke();
    ctx.strokeStyle = "rgba(150,138,112,0.45)";
    ctx.beginPath(); ctx.moveTo(s[3]![0] + 2, s[3]![1] - 1); ctx.lineTo(s[2]![0] - 2, s[2]![1] - 1); ctx.stroke();
    hctx.fillStyle = "#fff"; poly(hctx, s); hctx.fill();
    // cracks
    if (r() < 0.55) {
      const cx = (s[0]![0] + s[1]![0]) / 2 + (r() - 0.5) * 50, cy = y0 + 4;
      let px = cx, py = cy;
      ctx.strokeStyle = "rgba(140,128,105,0.7)"; ctx.lineWidth = 1.3; hctx.strokeStyle = "#555"; hctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, py); hctx.beginPath(); hctx.moveTo(px, py);
      const steps = 3 + Math.floor(r() * 4);
      for (let i = 0; i < steps && py < y1 - 6; i++) {
        px += (r() - 0.5) * 30; py += (y1 - y0) / steps * (0.6 + r() * 0.5);
        ctx.lineTo(px, py); hctx.lineTo(px, py);
        if (r() < 0.3) { ctx.moveTo(px, py); ctx.lineTo(px + (r() - 0.5) * 24, py + 6); ctx.moveTo(px, py); }
      }
      ctx.stroke(); hctx.stroke();
    }
    // speckles and wear
    for (let k = 0; k < 6; k++) {
      const t = r(), u = r();
      const ax = s[0]![0] + (s[1]![0] - s[0]![0]) * t, bx = s[3]![0] + (s[2]![0] - s[3]![0]) * t;
      const px = ax + (bx - ax) * u, py = y0 + (y1 - y0) * u;
      ctx.fillStyle = r() < 0.6 ? "rgba(150,138,112,0.25)" : "rgba(255,255,248,0.4)";
      ctx.beginPath(); ctx.ellipse(px, py, 1.5 + r() * 4, 1 + r() * 1.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // front face (the lip) with vertical cracks
  const lip: Pt[] = [];
  for (let i = 0; i <= 40; i++) { const x = -M + (i / 40) * CW; lip.push([x, frontEdge(x)]); }
  for (let i = 40; i >= 0; i--) { const x = -M + (i / 40) * CW; lip.push([x, frontEdge(x) + LIP + Math.sin(x * 0.05) * 3]); }
  const lg = ctx.createLinearGradient(0, FRONT, 0, FRONT + LIP + 6);
  lg.addColorStop(0, "#c5bba2"); lg.addColorStop(1, "#9a8f77");
  ctx.fillStyle = lg; poly(ctx, lip); ctx.fill();
  ctx.strokeStyle = "rgba(255,250,236,0.9)"; ctx.lineWidth = 2;
  ctx.beginPath(); lip.slice(0, 41).forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 1) : ctx.moveTo(x, y + 1))); ctx.stroke();
  ctx.strokeStyle = "rgba(110,100,80,0.55)"; ctx.lineWidth = 1.5;
  for (let x = -M + 40; x < W + M; x += 60 + r() * 90) { const y = frontEdge(x); ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + (r() - 0.5) * 8, y + LIP - 2); ctx.stroke(); }
  hctx.fillStyle = "#888"; poly(hctx, lip); hctx.fill();

  // light: soft sunny pools and a faint shade toward the front
  for (let i = 0; i < 7; i++) {
    const x = r() * W, y = BACK + 30 + r() * 200, rad = 90 + r() * 120;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, "rgba(255,255,245,0.16)"); g.addColorStop(1, "rgba(255,255,245,0)");
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.4); ctx.translate(-x, -y);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  const sh = ctx.createLinearGradient(0, BACK, 0, FRONT);
  sh.addColorStop(0, "rgba(255,250,230,0.12)"); sh.addColorStop(1, "rgba(120,110,90,0.08)");
  ctx.fillStyle = sh; ctx.fillRect(-M, BACK, CW, FRONT - BACK);
  // spot markers (where critters stand)
  for (const s of spots) {
    ctx.fillStyle = "rgba(120,110,92,0.22)";
    ctx.beginPath(); ctx.ellipse(s.x, s.y + 42, 44, 12, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/** Blurred ruins right in front of the camera (strong depth of field). */
function paintFront(ctx: Ctx) {
  const r = rng(53);
  ctx.save();
  ctx.filter = "blur(4px)";
  const block = (x: number, y: number, w: number, h: number, tilt: number) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
    const g = ctx.createLinearGradient(0, -h, 0, 0);
    g.addColorStop(0, "#5d9aa3"); g.addColorStop(0.15, "#3f7680"); g.addColorStop(1, "#244852");
    ctx.fillStyle = g; ctx.fillRect(-w / 2, -h, w, h);
    ctx.fillStyle = "#77b4bb"; ctx.fillRect(-w / 2, -h, w, 5);
    ctx.restore();
  };
  // a carved face block (original: round eyes and a band), pillars, broken slabs
  for (const [x, y, w, h, t] of [[90, 760, 170, 170, -0.06], [330, 770, 120, 110, 0.08], [560, 780, 220, 90, -0.03], [790, 760, 110, 150, 0.05], [1010, 775, 190, 120, -0.07], [1220, 760, 150, 180, 0.04]] as const) block(x, y, w, h, t);
  ctx.strokeStyle = "rgba(30,60,70,0.8)"; ctx.lineWidth = 5;
  for (const [x, y] of [[70, 650], [110, 650], [1205, 640], [1245, 640]] as const) { ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
  // soft light bokeh in front of the lens
  for (let i = 0; i < 9; i++) {
    const x = r() * W, y = 560 + r() * 160, rad = 14 + r() * 26;
    const g = ctx.createRadialGradient(x, y, rad * 0.6, x, y, rad);
    g.addColorStop(0, "rgba(220,255,250,0.14)"); g.addColorStop(1, "rgba(220,255,250,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
}

/** Normal map from a gray height canvas. */
function normalsFrom(h: HTMLCanvasElement, strength: number) {
  const w = h.width, hh = h.height;
  const d = h.getContext("2d")!.getImageData(0, 0, w, hh).data;
  const src = new Float32Array(w * hh);
  for (let i = 0; i < src.length; i++) src[i] = d[i * 4]! / 255;
  const H = blur(src, w, hh, 1.5, 2);
  const out = document.createElement("canvas"); out.width = w; out.height = hh;
  const img = out.getContext("2d")!.createImageData(w, hh), N = img.data;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let nx = -(H[x < w - 1 ? i + 1 : i]! - H[x > 0 ? i - 1 : i]!) * strength;
    let ny = (H[y < hh - 1 ? i + w : i]! - H[y > 0 ? i - w : i]!) * strength;
    let nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    N[i * 4] = (nx * 0.5 + 0.5) * 255; N[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; N[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; N[i * 4 + 3] = 255;
  }
  out.getContext("2d")!.putImageData(img, 0, 0);
  return out;
}

/** A drifting high cloud (flat cartoon style). */
function cloudCanvas(seed: number) {
  const c = document.createElement("canvas"); c.width = 320; c.height = 120;
  const ctx = c.getContext("2d")!;
  cumulus(ctx, 160, 96, 260, rng(seed), "#d4f0f6");
  return c;
}

export type Arena = { decal: (x: number, y: number, kind: "scorch" | "crack" | "splat", tint?: number) => void };

/** Builds the arena. `lit` = put the floor on the Light2D pipeline; `living` = drifting clouds, dust, light spots. */
export function buildArena(s: Phaser.Scene, spots: { x: number; y: number }[], lit: boolean, living: boolean): Arena {
  const tex = (key: string, make: () => HTMLCanvasElement, normal?: () => HTMLCanvasElement) => {
    if (!s.textures.exists(key)) { const t = s.textures.addCanvas(key, make()); if (normal) t?.setDataSource(normal()); }
    return key;
  };
  // soft contact shadow used under critters ("softShadow")
  tex("softShadow", () => {
    const c = document.createElement("canvas"); c.width = 128; c.height = 64;
    const x = c.getContext("2d")!, g = x.createRadialGradient(64, 32, 0, 64, 32, 62);
    g.addColorStop(0, "rgba(60,50,35,0.5)"); g.addColorStop(0.6, "rgba(60,50,35,0.32)"); g.addColorStop(1, "rgba(60,50,35,0)");
    x.save(); x.translate(64, 32); x.scale(1, 0.5); x.translate(-64, -32); x.fillStyle = g; x.beginPath(); x.arc(64, 32, 62, 0, Math.PI * 2); x.fill(); x.restore();
    return c;
  });
  const spotsKey = spots.map((p) => `${p.x | 0},${p.y | 0}`).join(";");
  const layer = (key: string, depth: number) => s.add.image(-M, -M, key).setOrigin(0).setDisplaySize(CW, CH).setDepth(depth);

  layer(tex("arena2:sky", () => { const { c, ctx } = layerCanvas(); paintSky(ctx); return c; }), -100);
  // high clouds drift slowly and wrap around
  for (let i = 0; i < 4; i++) {
    const key = tex(`arena2:cloud${i}`, () => cloudCanvas(100 + i * 17));
    const y = [70, 118, 46, 96][i]!, sc = [0.8, 0.55, 0.65, 0.45][i]!;
    const cl = s.add.image([180, 520, 860, 1150][i]!, y, key).setScale(sc).setAlpha(0.95).setDepth(-95);
    if (living) {
      const speed = 5 + i * 2; // px per second
      s.tweens.add({ targets: cl, x: W + 220, duration: ((W + 220 - cl.x) / speed) * 1000, onComplete: function loop() {
        cl.x = -220;
        s.tweens.add({ targets: cl, x: W + 220, duration: ((W + 440) / speed) * 1000, onComplete: loop });
      } });
    }
  }
  layer(tex("arena2:far", () => { const { c, ctx } = layerCanvas(); paintFar(ctx); return c; }), -90);
  layer(tex("arena2:dunes", () => { const { c, ctx } = layerCanvas(); paintDunes(ctx); return c; }), -80);
  let heightC: HTMLCanvasElement | null = null;
  const floorKey = tex(`arena2:floor:${spotsKey}`, () => {
    const { c, ctx } = layerCanvas();
    const h = layerCanvas();
    paintFloor(ctx, h.ctx, spots);
    heightC = h.c;
    return c;
  }, () => normalsFrom(heightC!, 2.5));
  const floor = layer(floorKey, -70);
  if (lit) floor.setPipeline("Light2D");
  layer(tex("arena2:front", () => { const { c, ctx } = layerCanvas(); paintFront(ctx); return c; }), 880);

  if (living) {
    // floating dust in the sunlight
    s.add.particles(0, 0, "p:glow", {
      x: { min: -40, max: W + 40 }, y: { min: 120, max: 560 }, lifespan: 7000, frequency: 240,
      speedX: { min: 4, max: 16 }, speedY: { min: -8, max: 4 }, scale: { start: 0.05, end: 0.025 },
      alpha: { values: [0, 0.7, 0.55, 0] }, blendMode: "ADD", tint: [0xfffbe0, 0xffffff],
    } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(860);
    // big soft light spots drifting over the platform
    s.add.particles(0, 0, "p:glow", {
      x: { min: -60, max: W + 60 }, y: { min: 280, max: 520 }, lifespan: 9000, frequency: 1400,
      speedX: { min: 3, max: 9 }, scale: { min: 0.6, max: 1.1 }, alpha: { values: [0, 0.09, 0.09, 0] },
      blendMode: "ADD", tint: 0xfffff0,
    } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(862);
    // now and then a leaf blows across
    if (s.textures.exists("s:leaf")) {
      s.add.particles(0, 0, "s:leaf", {
        x: -40, y: { min: 140, max: 480 }, lifespan: 9000, frequency: 3200,
        speedX: { min: 60, max: 110 }, speedY: { min: -10, max: 20 }, rotate: { start: 0, end: 720 }, scale: { min: 0.5, max: 0.8 },
        tint: [0x7cd94a, 0x9bd86a, 0xd8b04a], alpha: { values: [0, 0.95, 0.95, 0] },
      } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(865);
    }
  }

  return {
    decal(x, y, kind, tint) {
      const key = kind === "scorch" ? "p:scorch" : kind === "splat" ? "s:blob" : "p:sparkWeb";
      if (!s.textures.exists(key)) return;
      const d = s.add.image(x, y, key).setDepth(-60).setScale(kind === "splat" ? 1.6 : 0.42, kind === "splat" ? 0.5 : 0.16)
        .setTint(tint ?? (kind === "scorch" ? 0x2a1a10 : 0x5a5040)).setAlpha(0).setAngle(Math.random() * 20 - 10);
      s.tweens.add({ targets: d, alpha: kind === "crack" ? 0.4 : 0.5, duration: 120, onComplete: () =>
        s.tweens.add({ targets: d, alpha: 0, delay: 4500, duration: 2500, onComplete: () => d.destroy() }) });
    },
  };
}

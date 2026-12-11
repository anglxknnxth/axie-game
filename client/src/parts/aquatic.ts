// Aquatic parts. Frames: horn/back/ears grow up from (0,0); tail grows left from (0,0); mouth centered.
import { CLASS_COLOR } from "../theme";
import { at, circ, dark, ell, fill, ink, leaf, light, line, poly, shapeOf, shine, smooth, spike, star, type ClassParts } from "./ink";

const K = CLASS_COLOR.aquatic, KL = light(K, 0.35), KD = dark(K, 0.25);
const IVORY = 0xf4ecd8, CORAL = 0xff8a7a, GOLD = 0xffc83d, INK = 0x2a1f3d, PINK = 0xff7d9c;

/** Ridged fan shell (clam). */
function clam(c: CanvasRenderingContext2D, x: number, y: number, s: number, col: number) {
  const p = shapeOf([[x - 16 * s, y, 1], [x - 18 * s, y - 16 * s], [x - 8 * s, y - 28 * s], [x + 8 * s, y - 28 * s], [x + 18 * s, y - 16 * s], [x + 16 * s, y, 1]]);
  ink(c, p, col);
  for (let i = -2; i <= 2; i++) line(c, [[x + i * 3 * s, y - 2], [x + i * 7 * s, y - 24 * s]], dark(col, 0.35), 1.6);
}

export const aquatic: ClassParts = {
  horn: {
    reefGarden: (c) => {
      const b: [number, number, number][] = [[0, 0, -1.57], [-4, -14, -2.3], [3, -18, -0.9], [-10, -22, -1.9], [8, -28, -1.2]];
      for (const [x, y, a] of b) ink(c, spike(x, y, 18, 9, a, 0), CORAL, { line: 3 });
      for (const [x, y] of [[-14, -30], [12, -40], [-2, -38]] as const) ink(c, circ(x, y, 4.5), light(CORAL, 0.25), { line: 2.6 });
    },
    clamCleave: (c) => { clam(c, 0, 2, 1, KL); ink(c, circ(0, -8, 5), 0xfff6f0, { line: 2.4 }); shine(c, -1.6, -9.6, 1.6); },
    abyssGore: (c) => {
      ink(c, spike(0, 2, 50, 14, -1.45, 0.02), IVORY);
      for (let i = 1; i < 6; i++) { const y = 2 - i * 8; line(c, [[-6 + i * 0.9, y + 3], [5 - i * 0.6, y - 2]], dark(IVORY, 0.3), 1.6); }
    },
    heroBreaker: (c) => {
      ink(c, shapeOf([[-10, 2, 1], [-6, -18], [6, -46, 1], [12, -20], [10, 2, 1]]), K);
      line(c, [[-3, -2], [3, -36]], KL, 2.2);
      for (const y of [-8, -16, -24]) line(c, [[-6, y], [8, y - 4]], KD, 1.4);
    },
    conchJab: (c) => {
      ink(c, shapeOf([[-14, 2, 1], [-12, -14], [0, -40, 1], [12, -16], [14, 2, 1]]), 0xffd7c2);
      for (const t of [0.25, 0.5, 0.72]) line(c, [[-12 + t * 6, 2 - t * 40 + 6], [0, 2 - t * 40], [12 - t * 6, 2 - t * 40 + 6]], 0xd99a80, 1.8);
      ink(c, ell(2, -4, 5, 7), 0xff9fb4, { line: 2 });
    },
    starThrow: (c) => {
      ink(c, star(0, -16, 17, 5, 0.45, -1.4), 0xffa25a);
      for (const [x, y] of [[0, -26], [-9, -18], [8, -19], [-5, -8], [6, -9], [0, -16]] as const) fill(c, circ(x, y, 1.7), 0xfff1c8);
    },
  },
  back: {
    finDart: (c) => {
      ink(c, shapeOf([[-26, 6, 1], [-20, -10], [6, -34, 1], [2, -14], [14, 6, 1]]), K);
      for (const t of [0.25, 0.5, 0.75]) line(c, [[-22 + t * 30, 4], [-14 + t * 26, -6 - t * 20]], KD, 1.6);
    },
    snailHide: (c) => {
      ink(c, circ(-6, -14, 20), 0xffd7a8);
      line(c, Array.from({ length: 30 }, (_, i) => { const t = i / 29 * Math.PI * 3.6, r = 17 - t * 4.4; return [-6 + Math.cos(t) * r, -14 + Math.sin(t) * r] as [number, number]; }), 0xc98a52, 2.4);
      shine(c, -16, -24, 2.4);
    },
    sunkenWreck: (c) => {
      ink(c, shapeOf([[-28, 6, 1], [-24, -16], [-6, -30], [10, -26, 1], [6, -18, 1], [16, -12, 1], [18, 6, 1]]), 0xb9c7cf);
      line(c, [[-12, -24], [-8, -12], [-14, -2]], 0x6c7a84, 1.8, false);
      line(c, [[2, -20], [-2, -8]], 0x6c7a84, 1.8, false);
      fill(c, ell(-18, -6, 4, 3), 0x7ccf4d, 0.8); fill(c, ell(-4, -2, 3, 2), 0x7ccf4d, 0.8);
    },
    spinePoke: (c) => {
      for (let i = 0; i < 11; i++) { const a = Math.PI + (i / 10) * Math.PI; ink(c, spike(-6 + Math.cos(a) * 12, -8 + Math.sin(a) * 12, 18, 6, a), dark(K, 0.45), { line: 2.2, flat: true }); }
      ink(c, ell(-6, -6, 17, 14), dark(K, 0.35));
      shine(c, -12, -12, 2.6);
    },
    slipAway: (c) => {
      ink(c, shapeOf([[-24, 6, 1], [-24, -14], [-8, -34, 1], [0, -22], [10, -30, 1], [12, -12], [18, 6, 1]]), GOLD);
      for (const x of [-16, -8, 0, 8]) line(c, [[x, 4], [x + 2, -16]], dark(GOLD, 0.3), 1.6);
    },
    reefBloom: (c) => {
      for (const [x, y, a, l] of [[-16, 4, -2.1, 26], [-6, 4, -1.6, 34], [4, 4, -1.1, 24], [-11, -12, -2.5, 14], [0, -18, -0.9, 14]] as const) ink(c, spike(x, y, l, 9, a), CORAL, { line: 2.8 });
      for (const [x, y] of [[-26, -18], [-6, -30], [16, -16]] as const) ink(c, circ(x, y, 4.5), light(CORAL, 0.25), { line: 2.4 });
    },
  },
  tail: {
    shellHop: (c) => {
      // a forked tail of two fleshy lobes tipped with pearls
      for (const s of [-1, 1]) { ink(c, leaf(0, s * 2, 34, 8, Math.PI + s * 0.38, true), s < 0 ? K : KD, { line: 2.4 }); ink(c, circ(-32, s * 14, 4.2), IVORY, { line: 2 }); shine(c, -33, s * 14 - 1.5, 1.2); }
    },
    inkBubble: (c) => {
      ink(c, shapeOf([[0, -8], [-18, -10], [-34, -2], [-40, -18], [-32, -26], [-26, -18], [-30, -10], [-20, 6], [0, 8]]), 0x8b6bd6);
      for (const [x, y] of [[-14, 4], [-24, 2], [-33, -6]] as const) ink(c, circ(x, y, 2.4), 0xd7c8ff, { line: 1.4 });
    },
    sideSlap: (c) => {
      ink(c, shapeOf([[0, -9], [-16, -6], [-34, -26, 1], [-28, 0], [-34, 26, 1], [-16, 6], [0, 9]]), K);
      for (const a of [-0.6, -0.2, 0.2, 0.6]) line(c, [[-14, a * 4], [-30, a * 30]], KD, 1.5);
    },
    tailFlick: (c) => {
      for (let i = 0; i < 4; i++) ink(c, ell(-6 - i * 9, -i * 3, 8 - i * 0.6, 9 - i * 0.8, 0.3), i % 2 ? 0xff9a7a : 0xffb59a, { line: 2.6 });
      ink(c, leaf(-38, -10, 16, 6, Math.PI + 0.6, true), 0xff8a6a, { line: 2.4 });
      ink(c, leaf(-38, -10, 16, 6, Math.PI - 0.1, true), 0xff8a6a, { line: 2.4 });
    },
    salmonRun: (c) => {
      ink(c, shapeOf([[0, -8], [-14, -6], [-30, -24], [-42, -30, 1], [-36, -10], [-28, 0], [-36, 12], [-42, 28, 1], [-28, 20], [-14, 6], [0, 8]]), 0xfff3e6);
      fill(c, ell(-12, -2, 6, 4), 0xff7a3a); fill(c, ell(-30, -18, 5, 3, 0.6), 0xff7a3a); fill(c, ell(-30, 16, 4, 3, -0.5), 0xff7a3a);
    },
    bubbleOrb: (c) => {
      ink(c, shapeOf([[0, -8], [-20, -6], [-30, -16, 1], [-26, 0], [-30, 16, 1], [-20, 6], [0, 8]]), K);
      for (const [x, y, r] of [[-40, -20, 6], [-46, -4, 4], [-38, 8, 3.5]] as const) { ink(c, circ(x, y, r), 0xdff8ff, { line: 1.8, alpha: 0.9 }); shine(c, x - r * 0.35, y - r * 0.35, r * 0.3); }
    },
  },
  mouth: {
    gulp: (c) => {
      ink(c, ell(0, 0, 11, 8), 0x5a1d3a, { light: 0 });
      fill(c, ell(1, 4, 6, 3.4), PINK);
      for (const x of [-6, 0, 6]) fill(c, poly([[x - 2, -7], [x + 2, -7], [x, -3.5]]), 0xffffff);
    },
    crankySnap: (c) => { ink(c, ell(0, 0, 8, 7), 0xff8fb1); fill(c, ell(0, 0.5, 3.4, 2.6), 0x5a1d3a); shine(c, -3, -3, 1.4); },
    redTide: (c) => {
      ink(c, shapeOf([[-12, -3, 1], [12, -5, 1], [10, 5], [-10, 4]]), 0x5a1d3a, { light: 0 });
      for (let i = 0; i < 5; i++) { fill(c, poly([[-10 + i * 5, -4], [-6 + i * 5, -4.5], [-8 + i * 5, 1]]), 0xffffff); fill(c, poly([[-8 + i * 5, 4], [-4 + i * 5, 3.6], [-6 + i * 5, -0.5]]), 0xffffff); }
    },
    lureHook: (c) => {
      line(c, [[-11, -1], [0, 5], [11, -1]], INK, 2.6);
      line(c, [[0, -4], [-3, -12], [0, -18]], dark(K, 0.4), 1.8);
      ink(c, circ(0, -20, 3.4), 0xfff6a0, { line: 1.8 }); shine(c, -1, -21.4, 1.2);
    },
  },
};
void at; void smooth;

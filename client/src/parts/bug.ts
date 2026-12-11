// Bug parts. Frames: horn/back grow up from (0,0); tail grows left from (0,0); mouth centered.
import { CLASS_COLOR } from "../theme";
import { at, circ, dark, ell, fill, ink, inside, leaf, light, line, poly, shapeOf, shine, spike, type ClassParts } from "./ink";

const K = CLASS_COLOR.bug, KL = light(K, 0.35), KD = dark(K, 0.3);
const INK = 0x2a1f3d, WING = 0xe8f6ff, LEAF = 0x7ccf4d, YEL = 0xffd84a;

/** Antenna: curved stalk with a knob. */
function feeler(c: CanvasRenderingContext2D, x0: number, pts: [number, number][], knob: number) {
  line(c, [[x0, 0], ...pts], INK, 5);
  line(c, [[x0, 0], ...pts], dark(knob, 0.1), 2.4);
  const [x, y] = pts[pts.length - 1]!;
  ink(c, circ(x, y, 4.2), knob, { line: 2 });
}

/** Translucent veined wing from (0,0) along angle a. */
function gauze(c: CanvasRenderingContext2D, len: number, w: number, a: number, col: number) {
  ink(c, leaf(0, 0, len, w, a, true), col, { line: 2.2, lineCol: 0x6a7a9a, alpha: 0.85, shadow: 0.25 });
  const cos = Math.cos(a), sin = Math.sin(a);
  for (const t of [0.35, 0.6, 0.85]) line(c, [[0, 0], [cos * len * t - sin * w * 0.5, sin * len * t + cos * w * 0.5]], 0x8a9aba, 1, false);
  line(c, [[0, 0], [cos * len * 0.9, sin * len * 0.9]], 0x8a9aba, 1.2, false);
}

/** Segmented abdomen (ant, grub) pointing left. */
function segments(c: CanvasRenderingContext2D, n: number, r: number, col: number, bendY = 0) {
  for (let i = n - 1; i >= 0; i--) ink(c, ell(-6 - i * r * 1.3, i * bendY, r * (1 - i * 0.06), r * 0.85 * (1 - i * 0.04)), i % 2 ? dark(col, 0.1) : col, { line: 2.6 });
}

export const bug: ClassParts = {
  horn: {
    antennaPing: (c) => { feeler(c, -4, [[-8, -14], [-14, -30]], K); feeler(c, 4, [[8, -14], [16, -28]], K); },
    leafDisguise: (c) => {
      feeler(c, -4, [[-6, -16], [-12, -30]], LEAF); feeler(c, 4, [[8, -16], [14, -30]], LEAF);
      ink(c, leaf(-7, -18, 10, 4, -2.6), LEAF, { line: 1.8 }); ink(c, leaf(9, -18, 10, 4, -0.5), LEAF, { line: 1.8 });
    },
    pincerCrush: (c) => {
      for (const s of [-1, 1]) ink(c, shapeOf([[s * 2, 2, 1], [s * 10, -12], [s * 12, -26], [s * 4, -34, 1], [s * 6, -24], [s * 3, -12], [s * 0, 2, 1]]), KD);
    },
    grubAmbush: (c) => {
      for (let i = 0; i < 4; i++) ink(c, circ(-10 + i * 7, -6 - Math.sin(i * 1.2) * 6, 6), i % 2 ? LEAF : light(LEAF, 0.2), { line: 2.2 });
      fill(c, circ(13, -8, 1.6), INK); line(c, [[12, -13], [14, -19]], INK, 1.4);
    },
    thirdEyeGlare: (c) => {
      line(c, [[0, 2], [-2, -14], [2, -24]], KD, 4.2);
      ink(c, circ(2, -30, 9), 0xffffff); ink(c, circ(4, -30, 4.5), INK, { line: 0 }); shine(c, 2, -32, 1.6);
    },
    currentRush: (c) => {
      // a curved segmented horn with a pale glowing tip
      ink(c, shapeOf([[-8, 2, 1], [-8, -12], [-2, -24], [10, -32], [16, -28, 1], [6, -22], [3, -12], [8, 2, 1]]), 0x7a8ad8);
      for (const [x0, y0, x1, y1] of [[-7, -8, 4, -10], [-5, -16, 4, -18], [1, -24, 7, -25]] as const) line(c, [[x0, y0], [x1, y1]], dark(0x7a8ad8, 0.3), 1.3, false);
      ink(c, circ(15, -29, 3.8), 0xeaffff, { line: 1.8 });
      shine(c, 14, -30, 1.2);
    },
  },
  back: {
    barbJab: (c) => {
      ink(c, ell(-6, -10, 24, 13), 0xe8f0a0);
      for (let i = 0; i < 5; i++) { ink(c, spike(-22 + i * 8, -20 + Math.abs(i - 2) * 2, 10, 4, -1.57 - (i - 2) * 0.2), KD, { line: 1.8, flat: true }); line(c, [[-22 + i * 8, -18], [-24 + i * 8, -2]], dark(0xe8f0a0, 0.3), 1.2); }
    },
    droneBuzz: (c) => { gauze(c, 34, 9, -2.3, WING); gauze(c, 26, 7, -1.9, WING); at(c, -4, 0, 0, () => { fill(c, ell(0, -2, 9, 5), YEL); line(c, [[-4, -6], [-4, 2]], INK, 2); line(c, [[2, -6], [2, 2]], INK, 2); }); },
    squashSwat: (c) => {
      // pink wing cases (elytra) half open on the back, spotted
      for (const [a, col] of [[-2.3, 0xff8fb1], [-1.75, light(0xff8fb1, 0.15)]] as const) ink(c, leaf(4, 0, 32, 11, a, true), col, { line: 2.4 });
      for (const [x, y] of [[-10, -12], [-4, -22], [-16, -20], [2, -14]] as const) fill(c, circ(x, y, 2.6), dark(0xff8fb1, 0.45), 0.85);
    },
    wingGust: (c) => { gauze(c, 38, 11, -2.5, 0xf0fff6); gauze(c, 32, 10, -2.0, 0xf6f0ff); },
    beetleHex: (c) => {
      ink(c, ell(-6, -10, 24, 17), 0x2f6a4a);
      inside(c, ell(-6, -10, 24, 17), () => { fill(c, ell(-14, -18, 10, 5, -0.3), 0x7fe0a0, 0.45); });
      line(c, [[-6, -27], [-6, 6]], 0x173a28, 2);
      for (const [x, y] of [[-16, -10], [4, -10], [-14, -2], [2, -2]] as const) fill(c, circ(x, y, 2.2), YEL);
    },
    gumTrap: (c) => {
      // a sticky resin gland: an amber blob with slow drips
      ink(c, shapeOf([[-22, 2, 1], [-20, -14], [-6, -26], [10, -16], [12, 2, 1], [6, 6], [2, 0], [-6, 8], [-12, 0], [-18, 6]]), 0xe8a84a, { light: 0.4 });
      fill(c, ell(-8, -14, 8, 5, -0.4), 0xffe0a0, 0.6);
      shine(c, -12, -18, 2.4); shine(c, 2, -10, 1.4);
    },
  },
  tail: {
    itchAttack: (c) => { segments(c, 4, 9, 0xb8e06a); for (let i = 0; i < 4; i++) ink(c, spike(-6 - i * 11.7, -8, 8, 3.5, -1.57), KD, { line: 1.6, flat: true }); },
    numbLure: (c) => {
      // a lure tail: a thick segmented stalk curling up to a glowing bulb
      ink(c, shapeOf([[0, -6], [-14, -8], [-26, -14], [-32, -24], [-27, -27], [-22, -18], [-12, -1], [0, 6]]), K);
      for (const [x, y] of [[-8, -3], [-17, -8], [-25, -16]] as const) line(c, [[x, y - 4], [x + 2, y + 4]], KD, 1.2, false);
      ink(c, circ(-31, -31, 6), 0xffe6f0, { line: 2, lineCol: 0xd8457a, light: 0.6 });
      fill(c, circ(-31, -31, 3), 0xff8fb8, 0.8); shine(c, -33, -33, 1.4);
    },
    stinkCloud: (c) => {
      ink(c, ell(-18, -4, 16, 12, 0.3), 0x8de04a);
      line(c, [[-28, -10], [-12, -14]], dark(0x8de04a, 0.3), 1.4); line(c, [[-32, -2], [-8, -6]], dark(0x8de04a, 0.3), 1.4);
      ink(c, shapeOf([[-32, 8], [-35, 15], [-32, 18], [-29, 15]]), 0xb8ff6a, { line: 1.4 });
    },
    grubBurst: (c) => segments(c, 4, 9, 0xf6e6b0, -2),
    numbingOoze: (c) => { ink(c, ell(-18, -4, 16, 12, 0.3), 0x9a9088); for (const [x, y, r] of [[-22, -8, 3], [-12, -2, 2.4], [-26, 2, 2]] as const) fill(c, circ(x, y, r), 0x6a6058); },
    twinSting: (c) => { for (const s of [-1, 1]) { ink(c, spike(0, s * 3, 30, 9, Math.PI + s * 0.35), K); fill(c, ell(-14, s * 8, 4, 2, s * 0.35), INK, 0.6); } },
  },
  mouth: {
    leechSip: (c) => { ink(c, circ(0, 0, 8), 0xd84a5a); fill(c, circ(0, 0, 4.5), 0x5a1d3a); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; fill(c, circ(Math.cos(a) * 5.5, Math.sin(a) * 5.5, 1.1), 0xffffff); } },
    miteNip: (c) => { for (const s of [-1, 1]) ink(c, shapeOf([[s * 2, -4], [s * 12, -2], [s * 10, 6, 1], [s * 6, 2]]), KD, { line: 2 }); },
    ripClaw: (c) => { line(c, [[-8, 0], [8, 0]], INK, 2.4); for (const s of [-1, 1]) ink(c, spike(s * 8, 0, 7, 5, s < 0 ? Math.PI + 0.6 : -0.6), K, { line: 1.8 }); },
    dreadChomp: (c) => {
      line(c, [[-10, -2], [-4, 2], [0, 0], [4, 2], [10, -2]], INK, 2.4);
      ink(c, poly([[-4, 1], [0, 1], [0, 8], [-4, 8]]), 0xffffff, { line: 1.6, lineCol: INK, flat: true }); ink(c, poly([[0, 1], [4, 1], [4, 8], [0, 8]]), 0xffffff, { line: 1.6, lineCol: INK, flat: true });
    },
  },
};
void KL;

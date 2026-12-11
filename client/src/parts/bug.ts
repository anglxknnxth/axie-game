// Bug parts. Frames: horn/back grow up from (0,0); tail grows left from (0,0); mouth centered.
import { CLASS_COLOR } from "../theme";
import { at, circ, dark, ell, fill, ink, inside, leaf, light, line, poly, shapeOf, shine, spike, type ClassParts } from "./ink";

const K = CLASS_COLOR.bug, KL = light(K, 0.35), KD = dark(K, 0.3);
const INK = 0x2a1f3d, WING = 0xe8f6ff, LEAF = 0x7ccf4d, YEL = 0xffd84a;

/** Antenna: curved stalk with a knob. */
function feeler(c: CanvasRenderingContext2D, x0: number, pts: [number, number][], knob: number) {
  line(c, [[x0, 0], ...pts], INK, 2.6);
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
    "Feeler Horn": (c) => { feeler(c, -4, [[-8, -14], [-14, -30]], K); feeler(c, 4, [[8, -14], [16, -28]], K); },
    "Leafy Feelers": (c) => {
      feeler(c, -4, [[-6, -16], [-12, -30]], LEAF); feeler(c, 4, [[8, -16], [14, -30]], LEAF);
      ink(c, leaf(-7, -18, 10, 4, -2.6), LEAF, { line: 1.8 }); ink(c, leaf(9, -18, 10, 4, -0.5), LEAF, { line: 1.8 });
    },
    "Plier Horn": (c) => {
      for (const s of [-1, 1]) ink(c, shapeOf([[s * 2, 2, 1], [s * 10, -12], [s * 12, -26], [s * 4, -34, 1], [s * 6, -24], [s * 3, -12], [s * 0, 2, 1]]), KD);
    },
    "Crawler Horn": (c) => {
      for (let i = 0; i < 4; i++) ink(c, circ(-10 + i * 7, -6 - Math.sin(i * 1.2) * 6, 6), i % 2 ? LEAF : light(LEAF, 0.2), { line: 2.2 });
      fill(c, circ(13, -8, 1.6), INK); line(c, [[12, -13], [14, -19]], INK, 1.4);
    },
    "Eye Stalk": (c) => {
      line(c, [[0, 2], [-2, -14], [2, -24]], KD, 4.2);
      ink(c, circ(2, -30, 9), 0xffffff); ink(c, circ(4, -30, 4.5), INK, { line: 0 }); shine(c, 2, -32, 1.6);
    },
    "Drowsy Horn": (c) => {
      ink(c, shapeOf([[-12, 2, 1], [-8, -14], [8, -26], [20, -18, 1], [8, -14], [12, 2, 1]]), 0x7a8ad8);
      ink(c, circ(21, -16, 4.6), 0xffffff, { line: 2 });
      for (const [x, y] of [[-4, -8], [4, -14]] as const) fill(c, circ(x, y, 1.6), 0xffffff);
    },
  },
  back: {
    "Barbed Grub": (c) => {
      ink(c, ell(-6, -10, 24, 13), 0xe8f0a0);
      for (let i = 0; i < 5; i++) { ink(c, spike(-22 + i * 8, -20 + Math.abs(i - 2) * 2, 10, 4, -1.57 - (i - 2) * 0.2), KD, { line: 1.8, flat: true }); line(c, [[-22 + i * 8, -18], [-24 + i * 8, -2]], dark(0xe8f0a0, 0.3), 1.2); }
    },
    "Buzz Wings": (c) => { gauze(c, 34, 9, -2.3, WING); gauze(c, 26, 7, -1.9, WING); at(c, -4, 0, 0, () => { fill(c, ell(0, -2, 9, 5), YEL); line(c, [[-4, -6], [-4, 2]], INK, 2); line(c, [[2, -6], [2, 2]], INK, 2); }); },
    "Slipper Shell": (c) => {
      ink(c, shapeOf([[-30, 4], [-30, -8], [-18, -18], [8, -18], [18, -10], [18, 4]]), 0xff8fb1);
      ink(c, shapeOf([[-24, -12], [-16, -18], [4, -18], [8, -12]]), 0xffffff, { line: 2 });
      fill(c, circ(-6, -24, 5), 0xfff0f6); fill(c, circ(-1, -26, 4), 0xfff0f6);
    },
    "Gauze Wings": (c) => { gauze(c, 38, 11, -2.5, 0xf0fff6); gauze(c, 32, 10, -2.0, 0xf6f0ff); },
    "Scarab Shell": (c) => {
      ink(c, ell(-6, -10, 24, 17), 0x2f6a4a);
      inside(c, ell(-6, -10, 24, 17), () => { fill(c, ell(-14, -18, 10, 5, -0.3), 0x7fe0a0, 0.45); });
      line(c, [[-6, -27], [-6, 6]], 0x173a28, 2);
      for (const [x, y] of [[-16, -10], [4, -10], [-14, -2], [2, -2]] as const) fill(c, circ(x, y, 2.2), YEL);
    },
    "Slug Shell": (c) => {
      ink(c, circ(-6, -14, 18), 0xe8b46a);
      line(c, Array.from({ length: 26 }, (_, i) => { const t = (i / 25) * Math.PI * 3.2, r = 15 - t * 4.4; return [-6 + Math.cos(t) * r, -14 + Math.sin(t) * r] as [number, number]; }), 0xa0703a, 2.2);
      fill(c, ell(-20, 2, 8, 3), 0xbfe8ff, 0.7);
    },
  },
  tail: {
    "Spiny Larva": (c) => { segments(c, 4, 9, 0xb8e06a); for (let i = 0; i < 4; i++) ink(c, spike(-6 - i * 11.7, -8, 8, 3.5, -1.57), KD, { line: 1.6, flat: true }); },
    "Bait Tail": (c) => {
      line(c, [[0, 0], [-16, -4], [-30, 2]], 0xb8b8c8, 2);
      line(c, [[-30, 2], [-34, 12], [-28, 16], [-24, 12]], 0x9aa5b1, 2.6, true);
      ink(c, shapeOf([[-28, 4], [-36, 8], [-40, 2], [-34, -2]]), 0xff8fa0, { line: 1.8 });
    },
    "Acid Ant Tail": (c) => {
      ink(c, ell(-18, -4, 16, 12, 0.3), 0x8de04a);
      line(c, [[-28, -10], [-12, -14]], dark(0x8de04a, 0.3), 1.4); line(c, [[-32, -2], [-8, -6]], dark(0x8de04a, 0.3), 1.4);
      ink(c, shapeOf([[-32, 8], [-35, 15], [-32, 18], [-29, 15]]), 0xb8ff6a, { line: 1.4 });
    },
    "Grub Tail": (c) => segments(c, 4, 9, 0xf6e6b0, -2),
    "Pebble Ant Tail": (c) => { ink(c, ell(-18, -4, 16, 12, 0.3), 0x9a9088); for (const [x, y, r] of [[-22, -8, 3], [-12, -2, 2.4], [-26, 2, 2]] as const) fill(c, circ(x, y, r), 0x6a6058); },
    "Twin Stinger": (c) => { for (const s of [-1, 1]) { ink(c, spike(0, s * 3, 30, 9, Math.PI + s * 0.35), K); fill(c, ell(-14, s * 8, 4, 2, s * 0.35), INK, 0.6); } },
  },
  mouth: {
    "Leech Mouth": (c) => { ink(c, circ(0, 0, 8), 0xd84a5a); fill(c, circ(0, 0, 4.5), 0x5a1d3a); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; fill(c, circ(Math.cos(a) * 5.5, Math.sin(a) * 5.5, 1.1), 0xffffff); } },
    "Mite Mandibles": (c) => { for (const s of [-1, 1]) ink(c, shapeOf([[s * 2, -4], [s * 12, -2], [s * 10, 6, 1], [s * 6, 2]]), KD, { line: 2 }); },
    "Pinch Mouth": (c) => { line(c, [[-8, 0], [8, 0]], INK, 2.4); for (const s of [-1, 1]) ink(c, spike(s * 8, 0, 7, 5, s < 0 ? Math.PI + 0.6 : -0.6), K, { line: 1.8 }); },
    "Bunny Teeth": (c) => {
      line(c, [[-10, -2], [-4, 2], [0, 0], [4, 2], [10, -2]], INK, 2.4);
      ink(c, poly([[-4, 1], [0, 1], [0, 8], [-4, 8]]), 0xffffff, { line: 1.6, lineCol: INK, flat: true }); ink(c, poly([[0, 1], [4, 1], [4, 8], [0, 8]]), 0xffffff, { line: 1.6, lineCol: INK, flat: true });
    },
  },
};
void KL;

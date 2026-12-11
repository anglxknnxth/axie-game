// Plant parts. Frames: horn/back grow up from (0,0); tail grows left from (0,0); mouth centered.
import { CLASS_COLOR } from "../theme";
import { at, circ, dark, ell, fill, ink, inside, leaf, light, line, poly, rect, shapeOf, shine, spike, type ClassParts } from "./ink";

const K = CLASS_COLOR.plant, KL = light(K, 0.3), KD = dark(K, 0.3);
const INK = 0x2a1f3d, PINK = 0xff8fb8, ORANGE = 0xff8a30, PUMPKIN = 0xff9a3a, CREAM = 0xfff3e6, RED = 0xe8394a;

function veinLeaf(c: CanvasRenderingContext2D, x: number, y: number, len: number, w: number, a: number, col = K) {
  ink(c, leaf(x, y, len, w, a), col, { line: 2.6 });
  line(c, [[x, y], [x + Math.cos(a) * len * 0.85, y + Math.sin(a) * len * 0.85]], dark(col, 0.3), 1.3, false);
}

function flower(c: CanvasRenderingContext2D, x: number, y: number, r: number, petals: number, col: number, center = 0xffd84a) {
  for (let i = 0; i < petals; i++) { const a = (i / petals) * Math.PI * 2; ink(c, leaf(x, y, r, r * 0.42, a, true), col, { line: 2.2 }); }
  ink(c, circ(x, y, r * 0.34), center, { line: 2 });
  for (let i = 0; i < 4; i++) fill(c, circ(x + Math.cos(i * 1.6) * r * 0.15, y + Math.sin(i * 1.6) * r * 0.15, 0.9), dark(center, 0.4));
}

/** Root vegetable pointing left (carrot, yam...). */
function root(c: CanvasRenderingContext2D, len: number, w: number, col: number, ridges = 4) {
  ink(c, shapeOf([[0, -w], [-len * 0.5, -w * 0.75], [-len, 0, 1], [-len * 0.5, w * 0.75], [0, w]]), col);
  for (let i = 1; i <= ridges; i++) { const x = -len * (i / (ridges + 1)), h = w * (1 - i / (ridges + 2)) * 0.6; line(c, [[x, -h], [x - 2, -h * 0.2]], dark(col, 0.3), 1.4); }
}

export const plant: ClassParts = {
  horn: {
    bambooTroop: (c) => {
      ink(c, rect(-6, -34, 12, 36, 4), 0x8fd36a);
      for (const y of [-22, -10]) line(c, [[-6, y], [6, y]], dark(0x8fd36a, 0.35), 2.2, false);
      veinLeaf(c, 5, -26, 14, 4, -0.5);
    },
    soothingPetal: (c) => {
      line(c, [[0, 2], [0, -14]], KD, 3);
      ink(c, shapeOf([[-10, -14], [-12, -26], [-4, -38], [0, -30], [4, -38], [12, -26], [10, -14], [0, -10]]), PINK);
      line(c, [[0, -30], [0, -14]], dark(PINK, 0.25), 1.4);
      veinLeaf(c, 0, -8, 10, 3.5, -2.6); veinLeaf(c, 0, -8, 10, 3.5, -0.5);
    },
    thornSnare: (c) => {
      ink(c, shapeOf([[-9, 2, 1], [-10, -24], [0, -36], [10, -24], [9, 2, 1]]), 0x5fb84a);
      line(c, [[0, -32], [0, 0]], dark(0x5fb84a, 0.3), 1.4);
      for (const [x, y, a] of [[-9, -10, Math.PI], [-9, -22, Math.PI + 0.4], [9, -14, 0], [9, -26, -0.4], [0, -36, -1.57]] as const) line(c, [[x, y], [x + Math.cos(a) * 5, y + Math.sin(a) * 5]], CREAM, 1.6, false);
      ink(c, circ(0, -36, 3.4), PINK, { line: 1.6 });
    },
    seedShot: (c) => {
      ink(c, shapeOf([[-12, 2, 1], [-14, -12], [-6, -30], [6, -32], [12, -18], [10, 2, 1]]), K);
      ink(c, ell(1, -30, 6, 4, -0.2), KD, { line: 2 });
      for (const y of [-8, -18]) ink(c, circ(-1, y, 4), KL, { line: 1.6 });
    },
    honeyFeast: (c) => {
      // a closed flower bud with green sepals, a honey drop running down from its tip
      for (const a of [-2.4, -1.57, -0.74]) ink(c, spike(0, 2, 14, 8, a), 0x5fbf3a, { line: 2.2 });
      ink(c, shapeOf([[-9, -6], [-11, -18], [-5, -30], [0, -34, 1], [5, -30], [11, -18], [9, -6], [0, -2]]), 0xffe2a8);
      for (const x of [-4, 4]) line(c, [[x * 0.6, -6], [x, -26]], dark(0xffe2a8, 0.25), 1.2);
      ink(c, shapeOf([[-1, -32], [3, -26], [4, -18], [2, -14], [0, -18], [-1, -26]]), 0xffb020, { line: 1.6, light: 0.4 });
      shine(c, 2.6, -20, 1.2);
    },
    splinterStab: (c) => {
      ink(c, shapeOf([[-8, 2, 1], [-8, -20], [-14, -30, 1], [-4, -26], [0, -38, 1], [4, -24], [8, 2, 1]]), 0x9a6a3a);
      line(c, [[-3, -2], [-2, -20]], 0x6a4422, 1.4); ink(c, ell(1, -8, 3, 4), 0x6a4422, { line: 1.2 });
      veinLeaf(c, -14, -30, 9, 3.4, -2.4);
    },
  },
  back: {
    waterStore: (c) => {
      // a pitcher plant: a green-to-red pitcher with a lid leaf, water glinting inside
      const p = shapeOf([[-8, 2, 1], [-14, -10], [-14, -26], [-8, -36], [8, -36], [12, -26], [10, -10], [6, 2, 1]]);
      ink(c, p, 0x7ccf4d);
      inside(c, p, () => { fill(c, ell(-2, -10, 16, 16), 0xd84a5a, 0.55); for (const x of [-8, -2, 4]) line(c, [[x, 0], [x - 1, -30]], 0x3f8a2a, 1.2, true, 0.5); });
      ink(c, ell(0, -36, 9, 3.2), 0x3a6a3a, { line: 2 });
      fill(c, ell(0, -35.4, 6, 1.6), 0x9ad0f0, 0.9);
      ink(c, leaf(-6, -38, 18, 6, -2.5), 0x5fbf3a, { line: 2 });
    },
    freshBloom: (c) => { veinLeaf(c, -6, 2, 22, 7, -2.6); veinLeaf(c, -6, 2, 22, 7, -0.6); flower(c, -6, -18, 16, 6, PINK); },
    harvestGourd: (c) => {
      for (const [x, rx] of [[-20, 10], [8, 10], [-6, 14]] as const) ink(c, ell(x, -12, rx, 16), PUMPKIN);
      line(c, [[-6, -28], [-4, -36]], 0x6b8a3a, 3.4);
      veinLeaf(c, -4, -34, 12, 4, -0.4);
    },
    morningDew: (c) => { for (const [a, l] of [[-2.5, 26], [-1.9, 32], [-1.2, 26], [-0.7, 20]] as const) veinLeaf(c, -6, 2, l, 8, a, a === -1.9 ? KL : 0x5fd08a); },
    mushroomMend: (c) => {
      ink(c, rect(-12, -20, 12, 24, 5), CREAM);
      ink(c, shapeOf([[-30, -16], [-24, -34], [-6, -42], [12, -34], [18, -16]]), RED);
      for (const [x, y, r] of [[-18, -28, 3.6], [-4, -34, 3], [8, -24, 3.4], [-12, -20, 2.4]] as const) fill(c, circ(x, y, r), 0xffffff);
    },
    radishRocket: (c) => { for (const [a, l] of [[-2.3, 30], [-1.6, 36], [-0.9, 28]] as const) veinLeaf(c, -6, 4, l, 7.5, a); ink(c, ell(-6, 0, 12, 7), 0xf3e8ff, { line: 2.4 }); },
  },
  tail: {
    raindropWard: (c) => {
      // a rolled leaf tail holding a raindrop at its tip
      ink(c, shapeOf([[0, -9], [-14, -12], [-28, -8], [-36, 0, 1], [-28, 6], [-14, 8], [0, 8]]), 0x5fbf3a);
      line(c, [[0, 0], [-16, -1], [-34, 0]], dark(0x5fbf3a, 0.3), 1.4);
      for (const x of [-8, -16, -24]) line(c, [[x, -1], [x - 4, -8]], dark(0x5fbf3a, 0.25), 1, false);
      line(c, [[-6, 6], [-16, 3], [-26, 5]], light(0x5fbf3a, 0.3), 1.6, true, 0.7);
      ink(c, shapeOf([[-36, -2, 1], [-41, 6], [-38, 11], [-33, 10], [-32, 4]]), 0xbfe8ff, { line: 1.6, lineCol: 0x2f93c9, light: 0.5 });
      shine(c, -37, 6, 1.2);
    },
    rootMallet: (c) => { root(c, 38, 8, ORANGE); for (const a of [0.3, 0.7, 1.1]) veinLeaf(c, -2, -4, 14, 3.4, -a, 0x5fbf3a); },
    reedWhip: (c) => {
      // a reed tail: a thick green stalk curving up into a brown seed head
      ink(c, shapeOf([[0, -6], [-14, -10], [-24, -20], [-30, -34], [-25, -35], [-20, -24], [-12, -2], [0, 6]]), 0x6b9a3a);
      ink(c, shapeOf([[-31, -32], [-35, -42], [-34, -52], [-28, -56], [-23, -50], [-23, -38], [-25, -32]]), 0x8a5a2b);
      for (const y of [-38, -44, -50]) line(c, [[-33, y], [-25, y - 1]], dark(0x8a5a2b, 0.3), 1, false);
      line(c, [[-28, -56], [-27, -62]], 0x6b9a3a, 2);
    },
    sporePuff: (c) => { root(c, 32, 10, 0xb85a8a, 3); line(c, [[-32, 0], [-40, 4]], dark(0xb85a8a, 0.3), 1.6); },
    onionTears: (c) => {
      ink(c, shapeOf([[0, -5], [-16, -6], [-22, 0], [-16, 6], [0, 5]]), 0xfffbf0);
      for (const [a, l] of [[-2.7, 30], [-2.4, 34], [-3.0, 26]] as const) ink(c, spike(-20, 0, l, 5, a, -0.05), 0x5fbf3a, { line: 2.2 });
    },
    pepperPop: (c) => {
      ink(c, shapeOf([[0, -7], [-18, -8], [-34, 2], [-40, 12, 1], [-30, 6], [-16, 6], [0, 6]]), RED);
      ink(c, shapeOf([[2, -8], [-4, -10], [-6, -4], [-2, 2], [4, 6]]), 0x5fbf3a, { line: 2 });
      shine(c, -16, -4, 2);
    },
  },
  mouth: {
    sapBite: (c) => {
      ink(c, shapeOf([[-12, 0], [0, -6], [12, 0], [0, 8]]), 0xd84a5a, { light: 0 });
      for (let i = 0; i < 4; i++) { fill(c, poly([[-9 + i * 6, -3], [-6 + i * 6, -3], [-7.5 + i * 6, 2]]), 0xffffff); }
      line(c, [[-12, 0], [0, -6], [12, 0]], 0x5fbf3a, 2.8); line(c, [[-12, 0], [0, 8], [12, 0]], 0x5fbf3a, 2.8);
    },
    groveBlessing: (c) => { line(c, [[-3, -5], [2, -2], [-3, 1], [2, 4], [-3, 7]], INK, 2.2); },
    leafyLunch: (c) => { line(c, [[-9, -1], [-4, 3], [0, 0], [4, 3], [9, -1]], INK, 2.4); veinLeaf(c, 6, 2, 12, 4, 0.3); },
    greensSnatch: (c) => { line(c, [[-8, -1], [0, 4], [8, -1]], INK, 2.4); line(c, [[0, 4], [0, 10]], KD, 1.8); veinLeaf(c, 0, 10, 7, 2.6, 0.4); veinLeaf(c, 0, 10, 7, 2.6, 2.7); },
  },
};
void at;

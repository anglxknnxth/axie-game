// Bird parts. Frames: horn/back grow up from (0,0); tail grows left from (0,0); mouth centered.
import { CLASS_COLOR } from "../theme";
import { at, circ, dark, ell, fill, ink, leaf, light, line, poly, shapeOf, shine, spike, type ClassParts } from "./ink";

const K = CLASS_COLOR.bird, KL = light(K, 0.4), KD = dark(K, 0.25);
const BEAK = 0xffb347, INK = 0x2a1f3d, GOLD = 0xffd84a, PAPER = 0xfff3e6;

/** A feather: vane with a shaft line, from (x,y) along angle a. */
function feather(c: CanvasRenderingContext2D, x: number, y: number, len: number, w: number, a: number, col: number) {
  ink(c, leaf(x, y, len, w, a, true), col, { line: 2.6 });
  line(c, [[x, y], [x + Math.cos(a) * len * 0.92, y + Math.sin(a) * len * 0.92]], dark(col, 0.3), 1.4, false);
}

/** A rounded wing with layered feather tips. */
function wing(c: CanvasRenderingContext2D, col: number, tips: number) {
  ink(c, shapeOf([[6, 4], [-6, -14], [-24, -26], [-40, -28, 1], [-34, -18], [-38, -10, 1], [-30, -4], [-32, 4, 1], [-18, 6]]), col);
  for (let i = 0; i < tips; i++) line(c, [[-12 - i * 6, -12 + i], [-26 - i * 4, -4 + i * 2]], dark(col, 0.25), 1.4);
}

export const bird: ClassParts = {
  horn: {
    "Bugle Crest": (c) => {
      ink(c, shapeOf([[-3, 2, 1], [-3, -20], [-14, -34, 1], [14, -34, 1], [3, -20], [3, 2, 1]]), GOLD);
      ink(c, ell(0, -34, 14, 4), light(GOLD, 0.3), { line: 2.2 }); fill(c, ell(0, -34, 8, 2), dark(GOLD, 0.4));
    },
    "Comb Crest": (c) => { ink(c, shapeOf([[-14, 2, 1], [-16, -12], [-10, -22], [-4, -12], [0, -28], [6, -14], [12, -24], [16, -8], [14, 2, 1]]), 0xff4d5a); },
    "Eggshell Cap": (c) => {
      ink(c, shapeOf([[-16, 2, 1], [-16, -16], [0, -30], [16, -16], [16, 2, 1], [10, -4, 1], [4, 2, 1], [-2, -4, 1], [-8, 2, 1], [-12, -4, 1]]), 0xfffbf0);
      fill(c, ell(-6, -18, 3, 2), 0xd8c8a0); fill(c, ell(6, -12, 2.4, 1.8), 0xd8c8a0);
    },
    "Quill Horn": (c) => { feather(c, 0, 2, 40, 7, -1.3, KL); fill(c, circ(5, -34, 2.6), INK); },
    "Falcon Crest": (c) => { for (const [a, l] of [[-2.0, 26], [-1.6, 32], [-1.2, 26]] as const) feather(c, 0, 2, l, 5.5, a, a === -1.6 ? KD : K); },
    "Sharpshooter Crest": (c) => {
      feather(c, -4, 2, 30, 6, -1.8, K);
      ink(c, circ(8, -20, 9), 0xffffff, { line: 2.4, lineCol: 0xd8394a });
      ink(c, circ(8, -20, 5), 0xff5a6a, { line: 0 }); fill(c, circ(8, -20, 2), 0xffffff);
    },
  },
  back: {
    "Balloon Crest": (c) => {
      line(c, [[0, 2], [-4, -14], [2, -24]], 0x8a7a9a, 1.4);
      ink(c, ell(2, -38, 13, 15), 0xff6b9a); fill(c, poly([[0, -23], [4, -23], [2, -20]]), 0xd8456a); shine(c, -3, -44, 3);
    },
    "Courier Wing": (c) => {
      wing(c, KL, 3);
      ink(c, poly([[-10, -30], [8, -30], [8, -18], [-10, -18]]), PAPER, { line: 2 });
      line(c, [[-10, -30], [-1, -23], [8, -30]], 0xc8b8a0, 1.4, false); fill(c, circ(-1, -22, 2), 0xd8394a);
    },
    "Cupid Wing": (c) => {
      wing(c, 0xffffff, 2);
      ink(c, shapeOf([[4, -30], [8, -36], [13, -30], [8, -22, 1]]), 0xff5f8a, { line: 1.8 });
      ink(c, shapeOf([[-4, -30], [0, -36], [4, -30]]), 0xff5f8a, { line: 0 });
    },
    "Omen Wing": (c) => {
      ink(c, shapeOf([[6, 4], [-6, -14], [-20, -30], [-42, -34, 1], [-34, -24, 1], [-44, -18, 1], [-32, -12, 1], [-40, -2, 1], [-26, 0, 1], [-28, 8, 1], [-14, 4]]), 0x3a2a4a);
      fill(c, circ(-20, -16, 2.6), 0xff4d5a); fill(c, circ(-12, -12, 2), 0xff4d5a);
    },
    "Diver Wing": (c) => { ink(c, shapeOf([[8, 2], [-10, -10], [-44, -18, 1], [-20, -2], [-4, 6]]), 0x5f8ad8); line(c, [[-6, -4], [-34, -14]], light(0x5f8ad8, 0.4), 1.6); },
    "Tri-Plume Back": (c) => { for (const [a, col] of [[-2.2, KL], [-1.6, K], [-1.0, light(K, 0.2)]] as const) feather(c, -6, 2, 30, 6.5, a, col); fill(c, circ(-6, 0, 5), GOLD); },
  },
  tail: {
    "Flare Tail": (c) => {
      for (const [a, col] of [[-2.7, 0xffd84a], [-3.0, 0xff9a30], [3.0, 0xff5a3a], [2.7, 0xffd84a]] as const) feather(c, 0, 0, 30, 7, a, col);
    },
    "Paper Fan Tail": (c) => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 8; i++) { const a = Math.PI - 0.9 + (i / 8) * 1.8; pts.push([Math.cos(a) * 34, Math.sin(a) * 34]); }
      ink(c, poly([[0, 0], ...pts]), PAPER);
      for (let i = 1; i < 8; i++) { const [x, y] = pts[i]!; line(c, [[0, 0], [x, y]], i % 2 ? 0xd8b8a0 : K, 1.4, false); }
      fill(c, circ(0, 0, 4), 0xd8394a);
    },
    "Swift Tail": (c) => { ink(c, shapeOf([[0, -6], [-20, -10], [-42, -24, 1], [-26, -2], [-42, 18, 1], [-20, 6], [0, 6]]), 0x3a4a7a); line(c, [[-6, 0], [-24, -2]], 0xffffff, 1.6); },
    "Puffy Tail": (c) => { for (const [x, y, r] of [[-10, -4, 9], [-20, 4, 8], [-22, -12, 8], [-30, -2, 7]] as const) { ink(c, circ(x, y, r), KL, { line: 2.4 }); line(c, [[x - r * 0.3, y - r * 0.2], [x - r * 0.7, y + r * 0.1]], K, 1.2); } },
    "Lone Plume Tail": (c) => { feather(c, 0, 0, 50, 8, -2.7, K); fill(c, ell(-40, -20, 4, 3, -0.4), GOLD); },
    "Fan Tail": (c) => {
      for (let i = 0; i < 5; i++) { const a = Math.PI - 0.9 + (i / 4) * 1.4; feather(c, 0, 0, 34, 7.5, a, i % 2 ? K : KL); const ex = Math.cos(a) * 28, ey = Math.sin(a) * 28; ink(c, circ(ex, ey, 3.4), 0x3fc5e8, { line: 1.2 }); fill(c, circ(ex, ey, 1.4), INK); }
    },
  },
  mouth: {
    "Owlet Beak": (c) => { ink(c, shapeOf([[-5, -3], [5, -3], [0, 7, 1]]), BEAK); },
    "Hooked Beak": (c) => { ink(c, shapeOf([[-8, -4], [8, -5], [12, 2], [8, 8, 1], [7, 2], [-6, 2]]), BEAK); line(c, [[-6, 1], [7, 1]], dark(BEAK, 0.4), 1.2); },
    "Olive Beak": (c) => {
      ink(c, shapeOf([[-7, -3], [9, -1, 1], [-7, 3]]), BEAK);
      line(c, [[4, 0], [16, 4]], 0x6b8a3a, 1.6);
      ink(c, leaf(10, 2, 7, 2.6, -0.4), 0x7ccf4d, { line: 1.2 }); ink(c, ell(16, 5, 3, 2.4), 0x5a7a2a, { line: 1.2 });
    },
    "Songbird Beak": (c) => {
      ink(c, poly([[-6, -4], [10, -6], [-4, 0]]), BEAK, { line: 2.2 }); ink(c, poly([[-4, 1], [8, 5], [-6, 4]]), dark(BEAK, 0.1), { line: 2.2 });
      at(c, -17, 0, -0.3, () => { fill(c, ell(0, 0, 2.6, 2), INK); line(c, [[2.2, 0], [2.2, -8], [5, -7]], INK, 1.4, false); });
    },
  },
};
void spike; void shine;

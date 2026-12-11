// Reptile parts. Frames: horn/back grow up from (0,0); tail grows left from (0,0); mouth centered.
import { CLASS_COLOR } from "../theme";
import { circ, dark, ell, fill, ink, inside, light, line, poly, rect, shapeOf, shine, spike, type ClassParts } from "./ink";

const K = CLASS_COLOR.reptile, KL = light(K, 0.35), KD = dark(K, 0.3);
const INK = 0x2a1f3d, BONE = 0xf4ecd8, GREEN = 0x6fbf6a, CLAY = 0xc98a52, PINK = 0xff7d9c;

/** Row of plates/spikes along the back from x0 to x1. */
function ridge(c: CanvasRenderingContext2D, x0: number, x1: number, n: number, h: number, col: number, round = false) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), x = x0 + (x1 - x0) * t, hh = h * (0.7 + Math.sin(t * Math.PI) * 0.45);
    ink(c, round ? shapeOf([[x - 6, 4, 1], [x - 5, -hh * 0.6], [x, -hh], [x + 5, -hh * 0.6], [x + 6, 4, 1]]) : spike(x, 4, hh + 4, 12, -1.57 - (t - 0.5) * 0.5), col, { line: 2.6 });
  }
}

export const reptile: ClassParts = {
  horn: {
    "Hook Horn": (c) => { ink(c, shapeOf([[-8, 2, 1], [-8, -18], [0, -34], [14, -36, 1], [6, -28], [4, -14], [8, 2, 1]]), BONE); line(c, [[-4, -6], [4, -8]], dark(BONE, 0.3), 1.4); },
    "Knobby Horn": (c) => { for (const [x, y, r] of [[0, -6, 9], [2, -18, 7.5], [-1, -28, 6], [2, -36, 4.5]] as const) ink(c, circ(x, y, r), KL, { line: 2.6 }); },
    "Dung Horn": (c) => {
      ink(c, spike(-4, 2, 24, 10, -1.9, 0.1), KD);
      ink(c, circ(10, -22, 11), 0x8a5a2b); for (const [x, y] of [[6, -26], [14, -20], [10, -16]] as const) fill(c, circ(x, y, 1.6), 0x5a3a1e);
    },
    "Scaled Horn": (c) => {
      const p = spike(0, 2, 38, 18, -1.57);
      ink(c, p, K);
      inside(c, p, () => { for (let y = -2; y > -36; y -= 6) for (let x = -10 + ((y / 6) % 2 ? 3 : 0); x < 10; x += 6) line(c, [[x - 3, y], [x, y - 3], [x + 3, y]], KD, 1.2, false); });
    },
    "Viper Horn": (c) => {
      ink(c, shapeOf([[-6, 2, 1], [-8, -14], [0, -24], [4, -32], [16, -34], [20, -28], [12, -24], [6, -14], [6, 2, 1]]), GREEN);
      fill(c, circ(14, -31, 1.8), 0xffd84a); line(c, [[20, -28], [25, -27], [27, -29]], 0xd8394a, 1.4, false);
      for (const y of [-6, -14]) line(c, [[-6, y], [6, y - 2]], dark(GREEN, 0.3), 1.6);
    },
    "Catapult Horn": (c) => {
      ink(c, rect(-4, -20, 8, 22, 3), 0x9a6a3a);
      ink(c, shapeOf([[0, -18, 1], [-20, -30, 1], [-24, -38], [-14, -40], [-12, -32]]), 0xb5773a, { line: 2.4 });
      ink(c, circ(-18, -40, 6), 0xa09a90); shine(c, -20, -42, 1.4);
    },
  },
  back: {
    "Spiked Shell": (c) => { ink(c, ell(-6, -8, 26, 16), KD); for (let i = 0; i < 4; i++) ink(c, spike(-22 + i * 11, -14 - Math.sin((i / 3) * Math.PI) * 8, 14, 7, -1.57 - (i - 1.5) * 0.25), BONE, { line: 2.2 }); },
    "Bone Fin": (c) => {
      ink(c, shapeOf([[-30, 4, 1], [-28, -16], [-12, -34], [8, -30], [16, -10], [18, 4, 1]]), light(0xff8a6a, 0.2), { alpha: 0.95 });
      for (const [x, h] of [[-20, 22], [-10, 32], [0, 32], [10, 22]] as const) line(c, [[x, 4], [x + 2, -h]], BONE, 3);
    },
    "Croc Ridge": (c) => ridge(c, -30, 14, 5, 14, GREEN, true),
    "Turtle Dome": (c) => {
      const p = shapeOf([[-32, 6, 1], [-28, -16], [-6, -28], [16, -16], [20, 6, 1]]);
      ink(c, p, 0x6f9a4a);
      inside(c, p, () => {
        for (const [x, y] of [[-6, -12], [-20, -4], [8, -4], [-6, 2]] as const) line(c, [[x - 7, y - 4], [x - 2, y - 9], [x + 5, y - 9], [x + 9, y - 3], [x + 5, y + 3], [x - 3, y + 3]], 0x3a5a2a, 2, false);
      });
    },
    "Spine Ridge": (c) => ridge(c, -30, 14, 6, 18, BONE),
    "Bramble Back": (c) => {
      line(c, [[-30, 2], [-20, -14], [-6, -6], [6, -22], [16, 2]], 0x6a4422, 3.6);
      for (const [x, y, a] of [[-24, -8, -2.4], [-14, -10, -1.2], [0, -12, -2], [8, -18, -0.8], [12, -8, -0.4]] as const) ink(c, spike(x, y, 8, 4, a), 0x8a5a2b, { line: 1.6, flat: true });
      ink(c, circ(-6, -6, 4), 0x9a3ad8, { line: 1.6 }); ink(c, circ(16, 2, 3.4), 0x9a3ad8, { line: 1.6 });
    },
  },
  tail: {
    "Gecko Tail": (c) => {
      ink(c, shapeOf([[0, -7], [-20, -8], [-34, -16], [-40, -28], [-32, -34], [-28, -26], [-30, -18], [-18, 4], [0, 7]]), GREEN);
      for (const [x, y] of [[-12, -2], [-24, -6], [-34, -24]] as const) fill(c, circ(x, y, 2), 0xffd84a);
    },
    "Jar Tail": (c) => {
      line(c, [[0, 0], [-16, -2], [-24, -10]], K, 7);
      ink(c, shapeOf([[-22, -14], [-38, -14], [-42, -2], [-36, 10], [-24, 10], [-18, -2]]), CLAY);
      ink(c, rect(-36, -20, 12, 7, 2), dark(CLAY, 0.15), { line: 2 });
      line(c, [[-38, -2], [-22, -2]], dark(CLAY, 0.35), 1.4);
    },
    "Beaded Tail": (c) => { for (let i = 0; i < 6; i++) ink(c, circ(-6 - i * 7, -Math.sin(i * 0.7) * 6, 6 - i * 0.4), i % 2 ? KL : 0xffd84a, { line: 2.2 }); },
    "Flake Tail": (c) => {
      ink(c, spike(0, 0, 40, 14, Math.PI - 0.2), K);
      for (let i = 0; i < 4; i++) ink(c, spike(-8 - i * 8, -4 + i * 1.6, 9, 6, -2.2), KL, { line: 1.8 });
    },
    "Club Tail": (c) => { line(c, [[0, 0], [-20, -4]], K, 10); ink(c, ell(-28, -6, 12, 10), KD); for (const [x, y, a] of [[-38, -6, Math.PI], [-28, -16, -1.57], [-28, 4, 1.57]] as const) ink(c, spike(x, y, 6, 6, a), BONE, { line: 1.8 }); },
    "Reed Snake Tail": (c) => {
      ink(c, shapeOf([[0, -6], [-16, -12], [-28, -6], [-36, -14], [-46, -14], [-46, -6], [-38, -4], [-28, 4], [-14, -2], [0, 6]]), GREEN);
      fill(c, circ(-42, -12, 1.4), INK); line(c, [[-46, -10], [-51, -9], [-53, -11]], 0xd8394a, 1.2, false);
      for (const x of [-8, -20, -32]) line(c, [[x, -8], [x - 3, 0]], dark(GREEN, 0.3), 1.4);
    },
  },
  mouth: {
    "Croc Jaw": (c) => {
      ink(c, shapeOf([[-12, -3, 1], [14, -3, 1], [12, 6], [-10, 5]]), 0x5a1d3a, { light: 0 });
      for (let i = 0; i < 5; i++) { fill(c, poly([[-10 + i * 5, -3], [-6 + i * 5, -3], [-8 + i * 5, 1.5]]), 0xffffff); }
      fill(c, ell(2, 3.4, 6, 1.8), PINK);
    },
    "Snapper Mouth": (c) => { ink(c, shapeOf([[-10, -4], [10, -4], [12, 2, 1], [0, 6], [-10, 2]]), dark(K, 0.1)); line(c, [[-10, 0], [12, 1]], INK, 1.6); },
    "Gummy Bite": (c) => { ink(c, shapeOf([[-10, -2], [10, -2], [0, 7]]), 0x5a1d3a, { light: 0 }); fill(c, ell(0, 3, 5, 2), PINK); },
    "Razor Grin": (c) => {
      line(c, [[-12, -3], [0, 3], [12, -3]], INK, 2.4);
      for (let i = 0; i < 5; i++) { const x = -8 + i * 4, y = -1.4 + Math.abs(x) * -0.18 + 2.2; fill(c, poly([[x - 1.6, y - 1], [x + 1.6, y - 1], [x, y + 3]]), 0xffffff); }
    },
  },
};
void shine; void circ;

// Beast parts. Frames: horn/back grow up from (0,0); tail grows left from (0,0); mouth centered.
import { CLASS_COLOR } from "../theme";
import { circ, dark, ell, fill, ink, leaf, light, line, poly, rect, shapeOf, shine, spike, type ClassParts } from "./ink";

const K = CLASS_COLOR.beast, KL = light(K, 0.4), KD = dark(K, 0.25);
const IVORY = 0xf4ecd8, WOOD = 0xb5773a, LEAF = 0x7ccf4d, INK = 0x2a1f3d, PINK = 0xff7d9c, CREAM = 0xfff3dc;

/** A fluffy tuft: overlapping round puffs. */
function tuft(c: CanvasRenderingContext2D, pts: [number, number, number][], col: number) {
  for (const [x, y, r] of pts) ink(c, circ(x, y, r), col, { line: 2.8 });
  for (const [x, y, r] of pts) fill(c, circ(x - r * 0.25, y - r * 0.25, r * 0.55), light(col, 0.25), 0.7);
}

export const beast: ClassParts = {
  horn: {
    "Arched Horn": (c) => {
      ink(c, shapeOf([[-10, 2, 1], [-14, -18], [-2, -36], [16, -34], [22, -24, 1], [10, -24], [2, -16], [6, 2, 1]]), IVORY);
      for (const t of [0.3, 0.55, 0.8]) line(c, [[-12 + t * 4, 2 - t * 30], [0 + t * 8, -2 - t * 30]], dark(IVORY, 0.25), 1.4);
    },
    "Sapling Antler": (c) => {
      ink(c, shapeOf([[-4, 2, 1], [-4, -20], [-14, -32, 1], [-2, -26], [2, -40, 1], [4, -24], [14, -30, 1], [6, -16], [4, 2, 1]]), WOOD);
      ink(c, leaf(-14, -32, 12, 5, -2.4), LEAF, { line: 2.2 }); ink(c, leaf(14, -30, 12, 5, -0.6), LEAF, { line: 2.2 }); ink(c, leaf(2, -40, 11, 4.5, -1.6), LEAF, { line: 2.2 });
    },
    "Tusk Horn": (c) => { ink(c, spike(-2, 2, 36, 14, -1.35, -0.12), IVORY); line(c, [[-6, -4], [6, -6]], dark(IVORY, 0.3), 1.6); line(c, [[-5, -12], [5, -14]], dark(IVORY, 0.3), 1.4); },
    "Jolly Horn": (c) => {
      ink(c, spike(-8, 2, 22, 12, -1.9, 0.1), K); ink(c, spike(8, 2, 22, 12, -1.25, -0.1), K);
      ink(c, circ(-15, -18, 5), 0xff6b6b, { line: 2.2 }); ink(c, circ(15, -18, 5), 0x5fc8ff, { line: 2.2 });
    },
    "Twinblade Horn": (c) => {
      for (const s of [-1, 1]) ink(c, shapeOf([[s * 3, 2, 1], [s * 6, -12], [s * 18, -34, 1], [s * 10, -12], [s * 10, 2, 1]]), 0xd8e2ea, { lineCol: 0x4a5866 });
      fill(c, rect(-8, -2, 16, 6, 2), WOOD);
    },
    "Wafer Horn": (c) => {
      ink(c, poly([[-12, 0], [12, 0], [0, -36]]), 0xe8b46a);
      for (let i = 1; i < 4; i++) { line(c, [[-12 + i * 3, -i * 9 + 0], [12 - i * 3, -i * 9]], 0xb5773a, 1.4, false); }
      line(c, [[-6, 0], [2, -30]], 0xb5773a, 1.2, false); line(c, [[6, 0], [-2, -30]], 0xb5773a, 1.2, false);
      ink(c, ell(0, -2, 15, 5), 0xfff3e6, { line: 2.2 });
    },
  },
  back: {
    "Valor Mane": (c) => tuft(c, [[-26, -2, 10], [-18, -16, 11], [-4, -22, 12], [10, -16, 11], [16, -2, 9], [-8, -6, 12]], dark(K, 0.15)),
    "Fuzzball Back": (c) => { tuft(c, [[-14, -10, 9], [-4, -20, 9], [8, -12, 9], [-4, -4, 10]], CREAM); },
    "Panther Back": (c) => {
      ink(c, shapeOf([[-30, 6, 1], [-24, -14], [0, -22], [22, -12], [24, 6, 1]]), 0x4a3a5a);
      for (const x of [-18, -6, 6]) line(c, [[x, -16], [x + 4, -4], [x, 4]], 0x2a1f3d, 2.6);
      shine(c, -14, -14, 2);
    },
    "Quiver Back": (c) => {
      for (const [x, col] of [[-8, 0xff6b6b], [0, 0x5fc8ff], [8, 0xffd84a]] as const) { line(c, [[x - 4, -10], [x - 8, -40]], WOOD, 2.2, false); ink(c, poly([[x - 12, -40], [x - 4, -42], [x - 9, -48]]), col, { line: 1.6 }); }
      ink(c, rect(-16, -18, 26, 26, 5), 0x8b5a2b);
      line(c, [[-16, -10], [10, -10]], 0x5a3a1e, 2);
    },
    "Wanderer Sash": (c) => {
      ink(c, shapeOf([[-30, 4], [-10, -14], [16, -18], [18, -10], [-6, -4], [-24, 10]]), 0x5fa8d8);
      ink(c, circ(-14, -18, 6), 0xff8a5a, { line: 2.4 }); ink(c, leaf(-14, -18, 12, 4, -2.6), 0xff8a5a, { line: 2 });
      line(c, [[-20, 2], [6, -12]], light(0x5fa8d8, 0.4), 1.6);
    },
    "Log Pack": (c) => {
      for (const [x, y] of [[-16, -6], [0, -6], [-8, -20]] as const) {
        ink(c, rect(x - 14, y - 6, 28, 12, 6), WOOD);
        ink(c, ell(x + 12, y, 5, 6), 0xe8c48a, { line: 2 });
        line(c, [[x + 12, y - 2], [x + 12, y + 2]], 0xb5773a, 1.2);
      }
      line(c, [[-4, -28], [-4, 4]], 0xc23a3a, 2.4);
    },
  },
  tail: {
    "Hamster Tail": (c) => { ink(c, ell(-6, 0, 9, 7), KL); shine(c, -9, -3, 1.8); },
    "Jackrabbit Tail": (c) => tuft(c, [[-10, 2, 9], [-16, -6, 8], [-4, -6, 7]], CREAM),
    "Fluffbun Tail": (c) => tuft(c, [[-12, 0, 11], [-24, -8, 10], [-20, 8, 9], [-32, 0, 8]], KL),
    "Grain Tail": (c) => {
      line(c, [[0, 0], [-20, -8], [-36, -24]], 0xc8a24a, 2.4);
      for (let i = 0; i < 5; i++) { const x = -18 - i * 4.5, y = -8 - i * 4; ink(c, leaf(x, y, 9, 3.2, -2.6), 0xf0c860, { line: 1.8 }); ink(c, leaf(x, y, 9, 3.2, -1.0), 0xf0c860, { line: 1.8 }); }
    },
    "Nutcrusher Tail": (c) => {
      ink(c, shapeOf([[0, -6], [-14, -10], [-28, -26], [-34, -44], [-22, -46], [-10, -34], [-6, -16], [0, 8]]), K);
      for (const t of [0.3, 0.55, 0.8]) line(c, [[-10 - t * 16, -8 - t * 30], [-4 - t * 14, -10 - t * 32]], KD, 1.6);
    },
    "Husky Tail": (c) => {
      ink(c, shapeOf([[0, -6], [-18, -14], [-30, -30], [-22, -40], [-12, -30], [-8, -16], [0, 8]]), 0x8a8fa0);
      fill(c, shapeOf([[-22, -40], [-12, -30], [-10, -22], [-20, -28]]), 0xffffff, 0.9);
    },
  },
  mouth: {
    "Smooch Lips": (c) => {
      ink(c, shapeOf([[-8, 0], [-3, -5], [0, -3], [3, -5], [8, 0], [0, 6]]), 0xff5f8a);
      line(c, [[-6, 0], [6, 0]], 0xc23a5a, 1.4);
      ink(c, shapeOf([[12, 2], [14.5, -1], [17, 2], [14.5, 6, 1]]), PINK, { line: 1.4 });
    },
    "Nutcrusher Jaw": (c) => {
      line(c, [[-10, -2], [0, 2], [10, -2]], INK, 2.6);
      ink(c, rect(-4, 1, 4, 7, 1.5), 0xffffff, { line: 1.6, lineCol: INK }); ink(c, rect(0, 1, 4, 7, 1.5), 0xffffff, { line: 1.6, lineCol: INK });
    },
    "Howler Snout": (c) => {
      ink(c, ell(2, 0, 13, 9), light(K, 0.5));
      ink(c, ell(4, 2, 7, 6), 0x5a1d3a, { light: 0 }); fill(c, ell(5, 5, 4, 2.2), PINK);
      ink(c, ell(-6, -6, 3.5, 2.6), INK, { line: 0 });
    },
    "Proud Grin": (c) => {
      ink(c, shapeOf([[-12, -3, 1], [12, -3, 1], [8, 5], [-8, 5]]), 0xffffff, { lineCol: INK, line: 2.4, flat: true });
      line(c, [[-11, 0.5], [11, 0.5]], INK, 1.4, false);
      for (const x of [-6, 0, 6]) line(c, [[x, -3], [x, 4]], INK, 1.2, false);
    },
  },
};
void spike;

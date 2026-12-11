// Beast parts. Frames: horn/back grow up from (0,0); tail grows left from (0,0); mouth centered.
import { CLASS_COLOR } from "../theme";
import { circ, dark, ell, fill, ink, inside, leaf, light, line, poly, rect, shapeOf, shine, spike, type ClassParts } from "./ink";

const K = CLASS_COLOR.beast, KL = light(K, 0.4), KD = dark(K, 0.25);
const IVORY = 0xf4ecd8, WOOD = 0xb5773a, LEAF = 0x7ccf4d, INK = 0x2a1f3d, PINK = 0xff7d9c, CREAM = 0xfff3dc;

/** A fluffy tuft: overlapping round puffs. */
function tuft(c: CanvasRenderingContext2D, pts: [number, number, number][], col: number) {
  for (const [x, y, r] of pts) ink(c, circ(x, y, r), col, { line: 2.8 });
  for (const [x, y, r] of pts) fill(c, circ(x - r * 0.25, y - r * 0.25, r * 0.55), light(col, 0.25), 0.7);
}

export const beast: ClassParts = {
  horn: {
    somersault: (c) => {
      ink(c, shapeOf([[-10, 2, 1], [-14, -18], [-2, -36], [16, -34], [22, -24, 1], [10, -24], [2, -16], [6, 2, 1]]), IVORY);
      for (const t of [0.3, 0.55, 0.8]) line(c, [[-12 + t * 4, 2 - t * 30], [0 + t * 8, -2 - t * 30]], dark(IVORY, 0.25), 1.4);
    },
    twigRush: (c) => {
      ink(c, shapeOf([[-4, 2, 1], [-4, -20], [-14, -32, 1], [-2, -26], [2, -40, 1], [4, -24], [14, -30, 1], [6, -16], [4, 2, 1]]), WOOD);
      ink(c, leaf(-14, -32, 12, 5, -2.4), LEAF, { line: 2.2 }); ink(c, leaf(14, -30, 12, 5, -0.6), LEAF, { line: 2.2 }); ink(c, leaf(2, -40, 11, 4.5, -1.6), LEAF, { line: 2.2 });
    },
    tuskJab: (c) => { ink(c, spike(-2, 2, 36, 14, -1.35, -0.12), IVORY); line(c, [[-6, -4], [6, -6]], dark(IVORY, 0.3), 1.6); line(c, [[-5, -12], [5, -14]], dark(IVORY, 0.3), 1.4); },
    cheerBrigade: (c) => {
      // two short furry stalks ending in pompom tufts
      for (const [s, col] of [[-1, 0xff6b6b], [1, 0x5fc8ff]] as const) {
      ink(c, spike(s * 5, 2, 18, 9, -1.57 + s * 0.35), K, { line: 2.4 });
      tuft(c, [[s * 12, -18, 5], [s * 15, -22, 4], [s * 10, -23, 4]], col);
      }
    },
    twinFangSlash: (c) => {
      // twin curved horns, thick at the root
      for (const s of [-1, 1]) ink(c, shapeOf([[s * 2, 2, 1], [s * 5, -10], [s * 14, -30, 1], [s * 13, -14], [s * 11, 2, 1]]), IVORY, { line: 2.4 });
      for (const s of [-1, 1]) line(c, [[s * 6, -4], [s * 9, -8]], dark(IVORY, 0.3), 1.2, false);
    },
    candyCharge: (c) => {
      // a twisted wafer-striped horn
      const p = spike(0, 2, 34, 15, -1.57, 0.04);
      ink(c, p, 0xf3d29a);
      inside(c, p, () => { for (let y = 0; y > -40; y -= 7) line(c, [[-12, y], [12, y - 7]], 0xff8fb8, 2.6, false, 0.9); });
      ink(c, ell(0, 1, 9, 3.4), 0xfff3e6, { line: 2 });
    },
  },
  back: {
    championsPrize: (c) => tuft(c, [[-26, -2, 10], [-18, -16, 11], [-4, -22, 12], [10, -16, 11], [16, -2, 9], [-8, -6, 12]], dark(K, 0.15)),
    pompomToss: (c) => { tuft(c, [[-14, -10, 9], [-4, -20, 9], [8, -12, 9], [-4, -4, 10]], CREAM); },
    rocketPounce: (c) => {
      ink(c, shapeOf([[-30, 6, 1], [-24, -14], [0, -22], [22, -12], [24, 6, 1]]), 0x4a3a5a);
      for (const x of [-18, -6, 6]) line(c, [[x, -16], [x + 4, -4], [x, 4]], 0x2a1f3d, 2.6);
      shine(c, -14, -14, 2);
    },
    paybackShot: (c) => {
      // porcupine quills fanning out of the back, banded, with colored tips
      for (const [a, l, col] of [[-2.3, 30, 0xff6b6b], [-1.95, 36, 0x5fc8ff], [-1.6, 38, 0xffd84a], [-1.25, 32, 0xff6b6b], [-0.95, 26, 0x5fc8ff]] as const) {
      const tx = Math.cos(a) * l, ty = Math.sin(a) * l;
      ink(c, spike(0, 2, l, 6, a), IVORY, { line: 2.2 });
      line(c, [[tx * 0.45, ty * 0.45 + 1], [tx * 0.52, ty * 0.52 + 1]], 0x5a3a1e, 2.4, false);
      ink(c, spike(tx * 0.72, ty * 0.72 + 1, l * 0.28, 3.6, a), col, { line: 1.4 });
      }
      ink(c, ell(0, 2, 16, 6), KD, { line: 2.2 });
    },
    duelistsStrike: (c) => {
      ink(c, shapeOf([[-30, 4], [-10, -14], [16, -18], [18, -10], [-6, -4], [-24, 10]]), 0x5fa8d8);
      ink(c, circ(-14, -18, 6), 0xff8a5a, { line: 2.4 }); ink(c, leaf(-14, -18, 12, 4, -2.6), 0xff8a5a, { line: 2 });
      line(c, [[-20, 2], [6, -12]], light(0x5fa8d8, 0.4), 1.6);
    },
    lumberjackSwing: (c) => {
      // woody bark plates along the spine, with a fresh sprout
      for (const [x, h, a] of [[-14, 18, -0.35], [0, 24, 0], [13, 17, 0.35]] as const) {
      const p = shapeOf([[x - 8, 3, 1], [x - 8, -h * 0.6], [x + Math.sin(a) * 8, -h], [x + 8, -h * 0.6], [x + 8, 3, 1]]);
      ink(c, p, WOOD, { line: 2.4 });
      for (const t of [-3, 2]) line(c, [[x + t, 0], [x + t + Math.sin(a) * 4, -h * 0.75]], dark(WOOD, 0.35), 1.2, true, 0.8);
      }
      line(c, [[0, -22], [3, -30]], 0x5a8a2a, 2);
      ink(c, leaf(3, -30, 10, 3.6, -0.6), LEAF, { line: 1.6 });
    },
  },
  tail: {
    burrowLeap: (c) => { ink(c, ell(-6, 0, 9, 7), KL); shine(c, -9, -3, 1.8); },
    rabbitKnife: (c) => tuft(c, [[-10, 2, 9], [-16, -6, 8], [-4, -6, 7]], CREAM),
    moonsip: (c) => tuft(c, [[-12, 0, 11], [-24, -8, 10], [-20, 8, 9], [-32, 0, 8]], KL),
    midnightPinch: (c) => {
      line(c, [[0, 0], [-20, -8], [-36, -24]], 0xc8a24a, 2.4);
      for (let i = 0; i < 5; i++) { const x = -18 - i * 4.5, y = -8 - i * 4; ink(c, leaf(x, y, 9, 3.2, -2.6), 0xf0c860, { line: 1.8 }); ink(c, leaf(x, y, 9, 3.2, -1.0), 0xf0c860, { line: 1.8 }); }
    },
    shellPelt: (c) => {
      ink(c, shapeOf([[0, -6], [-14, -10], [-28, -26], [-34, -44], [-22, -46], [-10, -34], [-6, -16], [0, 8]]), K);
      for (const t of [0.3, 0.55, 0.8]) line(c, [[-10 - t * 16, -8 - t * 30], [-4 - t * 14, -10 - t * 32]], KD, 1.6);
    },
    wildHowl: (c) => {
      // a bushy curled tail with a pale tip
      ink(c, shapeOf([[0, -8], [-14, -14], [-26, -26], [-28, -40], [-18, -44], [-12, -34], [-10, -22], [-2, -8], [0, 8]]), K);
      fill(c, shapeOf([[-28, -40], [-18, -44], [-12, -34], [-20, -36]]), CREAM, 0.95);
      for (const [x, y] of [[-10, -12], [-18, -20], [-22, -30]] as const) line(c, [[x, y], [x - 4, y - 3]], KD, 1.2, false, 0.7);
    },
  },
  mouth: {
    doomBrand: (c) => {
      ink(c, shapeOf([[-8, 0], [-3, -5], [0, -3], [3, -5], [8, 0], [0, 6]]), 0xff5f8a);
      line(c, [[-6, 0], [6, 0]], 0xc23a5a, 1.4);
      ink(c, shapeOf([[12, 2], [14.5, -1], [17, 2], [14.5, 6, 1]]), PINK, { line: 1.4 });
    },
    shellCracker: (c) => {
      line(c, [[-10, -2], [0, 2], [10, -2]], INK, 2.6);
      ink(c, rect(-4, 1, 4, 7, 1.5), 0xffffff, { line: 1.6, lineCol: INK }); ink(c, rect(0, 1, 4, 7, 1.5), 0xffffff, { line: 1.6, lineCol: INK });
    },
    shrillYip: (c) => {
      ink(c, ell(2, 0, 13, 9), light(K, 0.5));
      ink(c, ell(4, 2, 7, 6), 0x5a1d3a, { light: 0 }); fill(c, ell(5, 5, 4, 2.2), PINK);
      ink(c, ell(-6, -6, 3.5, 2.6), INK, { line: 0 });
    },
    pepUp: (c) => {
      ink(c, shapeOf([[-12, -3, 1], [12, -3, 1], [8, 5], [-8, 5]]), 0xffffff, { lineCol: INK, line: 2.4, flat: true });
      line(c, [[-11, 0.5], [11, 0.5]], INK, 1.4, false);
      for (const x of [-6, 0, 6]) line(c, [[x, -3], [x, 4]], INK, 1.2, false);
    },
  },
};
void spike;

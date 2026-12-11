// Eyes (drawn twice, near and far) and ears (drawn twice, left and right), one design per name.
// Eye frame: centered at (0,0), radius ~10. Ear frame: grows up from (0,0), ~26 tall.
import { CLASS_COLOR } from "../theme";
import { circ, dark, ell, fill, ink, leaf, light, line, poly, rgba, shapeOf, shine, spike, star, type C } from "./ink";

const INK = 0x2a1f3d, WHITE = 0xffffff;

/** Where the two eyes sit in the eyes layer: [x, y, scale x, scale y]. The near eye is on the left (the side of the
 *  head toward the viewer), the far eye on the right is a little narrower (it turns away). */
export const EYE_SPOTS: [number, number, number, number][] = [[-13, 1, 1, 1.04], [13, -1, 0.84, 1]];

/** A soft socket shadow around the eye (in the body's own color), so the eye sits in the face instead of on it. */
export function socket(c: C, skin: number) {
  c.save(); c.filter = "blur(2.2px)";
  fill(c, ell(-0.6, 1.4, 13.2, 13.8), dark(skin, 0.42), 0.38);
  c.restore();
}

/** White of the eye with outline, a soft shadow under the upper lid and a heavier lid line on top. */
function white(c: C, rx = 10, ry = 11) {
  ink(c, ell(0, 0, rx, ry), WHITE, { line: 2.4, lineCol: INK, light: 0, shadow: 0.2 });
  c.save(); c.beginPath(); ell(0, 0, rx - 1.2, ry - 1.2)(c); c.clip();
  const g = c.createLinearGradient(0, -ry, 0, -ry * 0.15);
  g.addColorStop(0, "rgba(60,40,90,0.36)"); g.addColorStop(1, "rgba(60,40,90,0)");
  c.fillStyle = g; c.fillRect(-rx, -ry, rx * 2, ry); c.restore();
  lid(c, rx, ry);
}
/** The upper lid line: thicker than the rest of the outline, with a small flick at the outer corner. */
function lid(c: C, rx: number, ry: number) {
  c.save(); c.beginPath(); c.ellipse(0, 0, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92);
  c.lineWidth = 3.6; c.lineCap = "round"; c.strokeStyle = rgba(INK); c.stroke();
  c.beginPath(); c.moveTo(rx * 0.86, -ry * 0.5); c.lineTo(rx * 1.12, -ry * 0.68); c.lineWidth = 2.2; c.stroke(); c.restore();
}
/** Round pupil with two catch-lights. */
function pupil(c: C, x: number, y: number, r: number, col = INK, iris?: number) {
  if (iris !== undefined) {
    // iris: lighter in the middle, a darker rim
    const R = r * 1.45, g = c.createRadialGradient(x - R * 0.2, y + R * 0.25, R * 0.1, x, y, R);
    g.addColorStop(0, rgba(light(iris, 0.35))); g.addColorStop(0.7, rgba(iris)); g.addColorStop(1, rgba(dark(iris, 0.45)));
    c.save(); c.beginPath(); circ(x, y, R)(c); c.fillStyle = g; c.fill(); c.restore();
  }
  fill(c, circ(x, y, r), col);
  // the sky reflected low in the eye, then the catch-lights
  c.save(); c.beginPath(); circ(x, y, (iris !== undefined ? r * 1.45 : r) - 0.4)(c); c.clip();
  fill(c, ell(x + r * 0.15, y + r * 1.05, r * 1.05, r * 0.55), 0xa8e4ff, 0.42); c.restore();
  shine(c, x - r * 0.45, y - r * 0.5, r * 0.44, 0.97);
  shine(c, x + r * 0.45, y + r * 0.4, r * 0.2, 0.8);
}
function brow(c: C, a: number, col = INK) { line(c, [[-10, -15 + a * 4], [0, -16], [10, -15 - a * 4]], col, 3); }

export type EyeDraw = (c: C) => void;

export const EYES: Record<string, EyeDraw> = {
  // aquatic
  "Bubble Eyes": (c) => { white(c, 11, 12); pupil(c, 1.5, 1, 6.5); shine(c, -5, -6, 2.4); },
  "Pearl Eyes": (c) => { ink(c, ell(0, 0, 10, 11), 0xfff2f6, { line: 2.6, lineCol: INK, light: 0 }); pupil(c, 1.5, 1, 4.6, INK, 0x7fd8ff); fill(c, ell(-3, -5, 4, 2, -0.5), 0xffd1e8, 0.8); },
  "Tide Gaze": (c) => { white(c); pupil(c, 2, 0, 4.8, INK, 0x2f93c9); line(c, [[-10, 5], [-5, 3], [0, 6], [5, 3], [10, 5]], INK, 2.2); },
  // beast
  "Ember Eyes": (c) => { white(c); pupil(c, 2, 1, 4.4, INK, 0xff8a30); brow(c, 0.8); },
  "Hunter Eyes": (c) => { white(c, 10, 9); pupil(c, 3, 1, 3.6); line(c, [[-11, -12], [10, -6]], INK, 3.4); },
  "Drowsy Eyes": (c) => {
    white(c, 10, 10); pupil(c, 1.5, 3, 4.2);
    ink(c, shapeOf([[-11, 1, 1], [-9, -8], [0, -12], [9, -8], [11, 1, 1]]), CLASS_COLOR.beast, { line: 2.4, lineCol: INK });
  },
  // bird
  "Bright Eyes": (c) => { white(c, 11, 12); pupil(c, 1, 1, 6); shine(c, 3, -5, 1.6); line(c, [[6, -10], [11, -14]], INK, 2); line(c, [[9, -6], [14, -8]], INK, 2); },
  "Owl Eyes": (c) => { ink(c, circ(0, 0, 13), light(CLASS_COLOR.bird, 0.5), { line: 2.4, lineCol: INK, light: 0 }); white(c, 9, 9); pupil(c, 1, 0, 5.4, INK, 0xffc83d); },
  "Starry Eyes": (c) => { white(c, 11, 11.5); fill(c, circ(1, 1, 7), 0x3a2a6a); fill(c, star(1, 1, 5.5, 4, 0.4), 0xffe27a); shine(c, -3, -4, 1.8); },
  // bug
  "Compound Eyes": (c) => {
    ink(c, ell(0, 0, 10, 12), 0x8a1d2a, { line: 2.6, lineCol: INK });
    for (let y = -8; y <= 8; y += 4) for (let x = -7 + (y % 8 ? 2 : 0); x <= 7; x += 4) fill(c, circ(x, y, 1.3), 0xff6a6a, 0.55);
    shine(c, -4, -6, 2.4);
  },
  "Glow Eyes": (c) => { ink(c, ell(0, 0, 10, 11), 0xd8ff6a, { line: 2.6, lineCol: INK, light: 0.5 }); fill(c, ell(1, 1, 5, 6), 0xffffff, 0.7); shine(c, -4, -5, 2); },
  "Bead Eyes": (c) => { ink(c, circ(0, 1, 6.5), INK, { line: 0 }); shine(c, -2.2, -1.4, 2.2); shine(c, 2.4, 3.2, 1); },
  // plant
  "Seed Eyes": (c) => { white(c); fill(c, ell(1.5, 1, 3.6, 5.6, 0.3), 0x6b4423); shine(c, 0, -2, 1.5); },
  "Dewdrop Eyes": (c) => { white(c, 11, 12); pupil(c, 1, 0, 5.6, INK, 0x5fbf3a); ink(c, poly([[-8, 9], [-6, 14], [-4, 9]]), 0x9fe8ff, { line: 1.4, lineCol: 0x2f93c9 }); },
  "Sprout Eyes": (c) => { white(c); pupil(c, 1.5, 1, 4.6); ink(c, leaf(-4, -11, 9, 3, -2.2), CLASS_COLOR.plant, { line: 1.6 }); ink(c, leaf(3, -11, 9, 3, -0.9), CLASS_COLOR.plant, { line: 1.6 }); },
  // reptile
  "Slit Eyes": (c) => { ink(c, ell(0, 0, 10, 11), 0xf5d44a, { line: 2.6, lineCol: INK, light: 0.4 }); fill(c, ell(1, 0, 2, 9), INK); shine(c, -4, -5, 1.8); },
  "Amber Eyes": (c) => { ink(c, ell(0, 0, 10, 11), 0xffb030, { line: 2.6, lineCol: INK, light: 0.4 }); fill(c, ell(1, 1, 3.4, 6), INK); shine(c, -3.5, -5, 2); line(c, [[-10, -11], [9, -13]], INK, 2.6); },
  "Scale Eyes": (c) => { white(c); pupil(c, 2, 1, 4.2, INK, 0x8b6bd6); for (const x of [-7, 0, 7]) ink(c, ell(x, -11, 4, 2.6), dark(CLASS_COLOR.reptile, 0.1), { line: 1.6 }); },
};

export type EarDraw = (c: C) => void;

const A = CLASS_COLOR.aquatic, B = CLASS_COLOR.beast, D = CLASS_COLOR.bird, U = CLASS_COLOR.bug, L = CLASS_COLOR.plant, R = CLASS_COLOR.reptile;

export const EARS: Record<string, EarDraw> = {
  "Fin Ears": (c) => { ink(c, shapeOf([[-9, 4, 1], [-7, -10], [4, -26, 1], [6, -8], [8, 4, 1]]), A); line(c, [[-2, 2], [2, -16]], dark(A, 0.3), 1.4); },
  "Gill Frills": (c) => { for (const a of [-2.1, -1.6, -1.1]) ink(c, leaf(0, 2, 24, 5, a, true), a === -1.6 ? light(A, 0.25) : A, { line: 2.4 }); },
  "Shell Ears": (c) => { ink(c, shapeOf([[-11, 2, 1], [-12, -12], [0, -22], [12, -12], [11, 2, 1]]), 0xffd7c2); for (const x of [-6, 0, 6]) line(c, [[x * 0.6, 0], [x, -18]], 0xd99a80, 1.4); },
  "Pointy Ears": (c) => { ink(c, poly([[-11, 4], [2, -26], [11, 4]]), B); fill(c, poly([[-5, 0], [2, -16], [6, 0]]), 0xff9ab5); },
  "Fluff Ears": (c) => { ink(c, ell(0, -10, 11, 13), B); for (const [x, y] of [[-4, -16], [3, -12], [-2, -6]] as const) fill(c, circ(x, y, 3), light(B, 0.4), 0.8); },
  "Torn Ear": (c) => { ink(c, poly([[-11, 4], [-2, -26], [3, -15], [6, -18], [11, 4]]), B); fill(c, poly([[-5, 0], [-1, -14], [4, 0]]), 0xff9ab5); },
  "Feather Tufts": (c) => { for (const a of [-2.0, -1.55, -1.1]) ink(c, leaf(0, 2, 26, 5, a), a === -1.55 ? light(D, 0.3) : D, { line: 2.4 }); },
  "Plume Ears": (c) => { ink(c, leaf(0, 2, 34, 7, -1.75), D); line(c, [[0, 0], [-6, -30]], dark(D, 0.3), 1.6); },
  "Down Ears": (c) => { for (const [x, y, r] of [[0, -8, 9], [-6, -14, 6], [5, -16, 6]] as const) ink(c, circ(x, y, r), light(D, 0.45), { line: 2.2 }); },
  "Feeler Ears": (c) => { line(c, [[0, 2], [-3, -12], [2, -22]], dark(U, 0.4), 3); ink(c, circ(2, -24, 5), U, { line: 2.2 }); },
  "Gauze Ears": (c) => { ink(c, leaf(0, 2, 26, 9, -1.7, true), 0xdff6ff, { line: 2, lineCol: dark(U, 0.3), alpha: 0.85 }); line(c, [[0, 0], [-2, -22]], dark(U, 0.2), 1.2); line(c, [[-1, -10], [-7, -16]], dark(U, 0.2), 1.2); },
  "Hopper Ears": (c) => { ink(c, spike(0, 2, 18, 7, -1.9), U, { line: 2.4 }); ink(c, spike(-6, -14, 16, 5, -0.9), dark(U, 0.15), { line: 2.2 }); },
  "Leaf Ears": (c) => { ink(c, leaf(0, 2, 28, 9, -1.6), L); line(c, [[0, 0], [0, -24]], dark(L, 0.35), 1.4); },
  "Petal Ears": (c) => { ink(c, leaf(0, 2, 24, 9, -1.6, true), 0xffa8d8); fill(c, ell(0, -8, 3, 5), 0xffe0f0, 0.8); },
  "Clover Ears": (c) => { line(c, [[0, 2], [0, -10]], dark(L, 0.3), 2.4); for (const a of [-2.4, -1.57, -0.74]) ink(c, circ(Math.cos(a) * 7, -12 + Math.sin(a) * 7, 6), L, { line: 2.2 }); },
  "Frill Ears": (c) => { ink(c, shapeOf([[-10, 4, 1], [-12, -14, 1], [-5, -8], [-2, -22, 1], [2, -10], [8, -18, 1], [10, 4, 1]]), R); },
  "Scaled Ears": (c) => { ink(c, ell(0, -10, 10, 13), R); for (const [x, y] of [[-3, -16], [3, -10], [-3, -4]] as const) ink(c, ell(x, y, 4, 3), light(R, 0.25), { line: 1.4 }); },
  "Crest Ears": (c) => { for (const [x, l] of [[-6, 18], [0, 26], [6, 18]] as const) ink(c, spike(x, 4, l, 7, -1.57), x ? R : light(R, 0.25), { line: 2.4 }); },
};

/** Default per class when a name is unknown. */
export const EYE_BY_CLASS: Record<string, string> = { aquatic: "Bubble Eyes", beast: "Ember Eyes", bird: "Bright Eyes", bug: "Compound Eyes", plant: "Seed Eyes", reptile: "Slit Eyes" };
export const EAR_BY_CLASS: Record<string, string> = { aquatic: "Fin Ears", beast: "Pointy Ears", bird: "Feather Tufts", bug: "Feeler Ears", plant: "Leaf Ears", reptile: "Frill Ears" };

/* ---------- expressions (drawn over both eyes, in the eyes layer's frame: eyes at (-14, 1) and (14, -1)) ---------- */

export type Mood = "angry" | "hurt" | "happy" | "sleepy" | "closed";


/** angry and sleepy sit over the open eyes (brows, lids); hurt and happy replace them (the eyes are hidden). */
export function drawMood(c: C, mood: Mood, skin: number) {
  for (const [x, y, kx, ky] of EYE_SPOTS) {
    c.save(); c.translate(x, y); c.scale(kx, ky);
    switch (mood) {
      case "angry": // a heavy lid cut at an angle and a frowning brow
        ink(c, poly([[-12, -13], [12, -13], [12, -2], [-12, -9]]), skin, { line: 2.4, lineCol: INK, light: 0 });
        line(c, [[-12, -14], [11, -6]], INK, 3.6, false);
        break;
      case "sleepy": // half-closed lids
        ink(c, shapeOf([[-12, 1, 1], [-10, -9], [0, -13], [10, -9], [12, 1, 1]]), skin, { line: 2.4, lineCol: INK, light: 0 });
        line(c, [[-10, 2], [0, 4], [10, 2]], INK, 2.2);
        break;
      case "closed": // a blink: gently shut lids
        line(c, [[-9, 0], [0, 4], [9, 0]], INK, 3.2);
        line(c, [[-10, -1], [-12, -3]], INK, 2);
        break;
      case "happy": // ^ ^
        line(c, [[-8, 3], [0, -5], [8, 3]], INK, 3.4);
        break;
      case "hurt": // > <, squeezed shut, with a small tear on the near eye
        line(c, x < 0 ? [[-7, -6], [5, 0], [-7, 6]] : [[7, -6], [-5, 0], [7, 6]], INK, 3.2, false);
        if (x > 0) ink(c, poly([[8, 4], [11, 12], [5, 12]]), 0x9fe8ff, { line: 1.2, lineCol: 0x2f93c9 });
        break;
    }
    c.restore();
  }
}

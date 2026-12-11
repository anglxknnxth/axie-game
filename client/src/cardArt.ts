// The full card face on a <canvas>: used by the Card Explorer, the team builder and (as a texture) the battle hand.
// Layout: energy gem on top, attack (orange) and shield (green) badges on the left edge,
// action art of a critter using the part, name ribbon, dark effect box with a range icon.
import type { Card, CardClass, Part } from "@game/engine";
import { drawClassIcon, paintCritter, PART_CENTER, type Look } from "./critterArt";
import { makeCanvas, type Pen } from "./pen";
import { CLASS_COLOR, FONT, hex, shade } from "./theme";

/** Logical size of a card canvas (the card body sits inside, with room for the gem and badges). */
export const CARD_CW = 210, CARD_CH = 300;
const BX = 12, BY = 16, BW = 192, BH = 280; // card body

const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function hexagon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

function label(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color = "#fff", stroke = "#1a1433", sw = 4) {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (sw) { ctx.lineWidth = sw; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** A critter whose parts all match the card's class; the card's own part keeps the card's part name. */
function lookFor(card: Card): Look {
  const parts = {} as Look["parts"];
  for (const p of ["horn", "mouth", "back", "tail"] as Part[]) parts[p] = { cls: card.class, name: p === card.part ? card.partName : `${card.name}${p}` };
  return { body: card.class, eyes: card.class, ears: card.class, eyesName: card.name, earsName: card.partName, parts };
}

/** Motion effects behind/over the critter: slashes (melee), streaks (ranged), rings and sparkles (support). */
function effects(ctx: CanvasRenderingContext2D, card: Card, x: number, y: number, w: number, h: number, front: boolean) {
  const v = hash(card.id);
  const light = hex(shade(CLASS_COLOR[card.class], 0.75));
  ctx.save();
  if (!front) {
    // rays from the art center
    const cx = x + w * 0.55, cy = y + h * 0.5;
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (v % 7) * 0.1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 260, cy + Math.sin(a) * 260);
      ctx.lineTo(cx + Math.cos(a + 0.12) * 260, cy + Math.sin(a + 0.12) * 260);
      ctx.fill();
    }
  } else if (card.range === "melee") {
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = 6 - i * 1.6;
      ctx.beginPath();
      ctx.arc(x + w * 0.42, y + h * 0.58, 46 + i * 12, -1.2 + (v % 3) * 0.15, -0.15 + i * 0.1);
      ctx.stroke();
    }
    ctx.strokeStyle = light;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x + w * 0.42, y + h * 0.58, 52, -1.1, -0.3); ctx.stroke();
  } else if (card.range === "ranged") {
    for (let i = 0; i < 5; i++) {
      const sy = y + 26 + ((v >> i) % 5) * 22 + i * 6;
      const sx = x + 18 + ((v >> (i + 2)) % 4) * 12;
      const g = ctx.createLinearGradient(sx, sy, sx + 70, sy);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(1, "rgba(255,255,255,0.9)");
      ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 70, sy - 10); ctx.stroke();
    }
    ctx.fillStyle = light;
    ctx.beginPath(); ctx.arc(x + 30, y + h * 0.42, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(x + 30, y + h * 0.42, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x + w * 0.55, y + h * 0.8, 70, 16, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 6; i++) {
      const sx = x + 20 + ((v >> i) % 9) * 18, sy = y + 18 + ((v >> (i + 3)) % 6) * 18, r = 2 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 2); ctx.lineTo(sx + r * 0.6, sy - r * 0.6); ctx.lineTo(sx + r * 2, sy); ctx.lineTo(sx + r * 0.6, sy + r * 0.6);
      ctx.lineTo(sx, sy + r * 2); ctx.lineTo(sx - r * 0.6, sy + r * 0.6); ctx.lineTo(sx - r * 2, sy); ctx.lineTo(sx - r * 0.6, sy - r * 0.6);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Small white glyph for the effect box icon: sword (melee), target (ranged), plus (support). */
function rangeGlyph(p: Pen, range: Card["range"], x: number, y: number) {
  p.fillStyle(0xffffff); p.lineStyle(3, 0xffffff);
  if (range === "melee") {
    p.lineBetween(x - 6, y + 6, x + 6, y - 6);
    p.lineStyle(2.5, 0xffffff); p.lineBetween(x - 7, y + 1, x - 1, y + 7);
  } else if (range === "ranged") {
    p.lineStyle(2, 0xffffff); p.strokeCircle(x, y, 7); p.fillCircle(x, y, 3);
  } else {
    p.fillRect(x - 2.5, y - 8, 5, 16); p.fillRect(x - 8, y - 2.5, 16, 5);
  }
}

/** Draws the card face. `dpr` = pixels per logical unit. */
export function cardCanvas(card: Card, dpr = 2, art: HTMLImageElement | null = null): HTMLCanvasElement {
  const { canvas, ctx, pen } = makeCanvas(CARD_CW, CARD_CH, 0, 0, 1, dpr);
  const c = CLASS_COLOR[card.class];
  if (art) { artFace(ctx, pen, card, art); overlays(ctx, card); return canvas; }

  // body + frame
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  roundRect(ctx, BX, BY, BW, BH, 18); ctx.fillStyle = "#1d2550"; ctx.fill();
  ctx.restore();
  roundRect(ctx, BX + 3, BY + 3, BW - 6, BH - 6, 15);
  const fg = ctx.createLinearGradient(0, BY, 0, BY + BH);
  fg.addColorStop(0, "#4f6fd8"); fg.addColorStop(1, "#2c3f99");
  ctx.fillStyle = fg; ctx.fill();

  // art window
  const ax = BX + 10, ay = BY + 10, aw = BW - 20, ah = 160;
  ctx.save();
  roundRect(ctx, ax, ay, aw, ah, 10); ctx.clip();
  const bg = ctx.createLinearGradient(0, ay, 0, ay + ah);
  bg.addColorStop(0, hex(shade(c, 0.25))); bg.addColorStop(1, hex(shade(c, -0.3)));
  ctx.fillStyle = bg; ctx.fillRect(ax, ay, aw, ah);
  effects(ctx, card, ax, ay, aw, ah, false);
  // critter zoomed toward the card's part
  const [px, py] = PART_CENTER[card.part];
  const k = 1.45;
  const facing = -1; // faces left, toward the badges
  const cx = ax + aw * 0.56 - px * 0.55 * k * facing, cy = ay + ah * 0.55 - py * 0.55 * k;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.25)"; ctx.shadowBlur = 6;
  paintCritter(ctx, pen, lookFor(card), cx, cy, k, facing);
  ctx.restore();
  effects(ctx, card, ax, ay, aw, ah, true);
  ctx.restore();
  roundRect(ctx, ax, ay, aw, ah, 10); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(20,26,60,0.8)"; ctx.stroke();

  // class badge (top right of the art)
  const bx = BX + BW - 24, by = BY + 26;
  ctx.fillStyle = hex(shade(c, -0.45)); ctx.beginPath(); ctx.arc(bx, by, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hex(c); ctx.beginPath(); ctx.arc(bx, by, 11, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(bx, by); drawClassIcon(pen, card.class as CardClass, 7); ctx.restore();

  // name ribbon
  const ry = ay + ah + 2, rh = 26;
  ctx.fillStyle = "#8ccbe0";
  for (const side of [-1, 1]) {
    const ex = side < 0 ? BX + 2 : BX + BW - 2;
    ctx.beginPath(); ctx.moveTo(ex, ry + 4); ctx.lineTo(ex - side * 14, ry + 4); ctx.lineTo(ex - side * 14, ry + rh + 4); ctx.lineTo(ex, ry + rh + 4); ctx.lineTo(ex - side * 5, ry + rh / 2 + 4); ctx.fill();
  }
  roundRect(ctx, BX + 10, ry, BW - 20, rh, 6);
  const rg = ctx.createLinearGradient(0, ry, 0, ry + rh);
  rg.addColorStop(0, "#e4fbff"); rg.addColorStop(1, "#aee8f7");
  ctx.fillStyle = rg; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = "#4b86b8"; ctx.stroke();
  let ns = 15;
  ctx.font = `bold ${ns}px ${FONT}`;
  while (ctx.measureText(card.name).width > BW - 34 && ns > 10) { ns -= 0.5; ctx.font = `bold ${ns}px ${FONT}`; }
  label(ctx, card.name, BX + BW / 2, ry + rh / 2 + 1, ns, "#16204a", "", 0);

  // effect box
  const ey = ry + rh + 6, eh = BY + BH - 8 - ey;
  roundRect(ctx, BX + 8, ey, BW - 16, eh, 10);
  ctx.fillStyle = "#121735"; ctx.fill();
  const ix = BX + 28, iy = ey + eh / 2;
  ctx.fillStyle = hex(shade(c, -0.1)); ctx.beginPath(); ctx.arc(ix, iy, 14, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  rangeGlyph(pen, card.range, ix, iy);
  const tw = BW - 16 - 46 - 8;
  let fs = 14, lines: string[] = [];
  for (; fs >= 9; fs -= 0.5) {
    ctx.font = `bold ${fs}px ${FONT}`;
    lines = wrap(ctx, card.text, tw);
    if (lines.length * fs * 1.2 <= eh - 10) break;
  }
  ctx.fillStyle = "#ffffff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const lh = fs * 1.2, top = iy - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, BX + 48, top + i * lh));

  overlays(ctx, card);
  return canvas;
}

/** Attack/shield badges on the left edge and the energy gem on top (both card styles). */
function overlays(ctx: CanvasRenderingContext2D, card: Card) {
  // attack and shield badges on the left edge
  const stat = (y: number, color: string, dark: string, n: number) => {
    hexagon(ctx, BX + 8, y, 21); ctx.fillStyle = dark; ctx.fill();
    hexagon(ctx, BX + 8, y - 1.5, 19);
    const g = ctx.createLinearGradient(0, y - 20, 0, y + 20);
    g.addColorStop(0, color); g.addColorStop(1, dark);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.stroke();
    label(ctx, String(n), BX + 8, y - 1, n >= 100 ? 16 : 18, "#fff", dark, 4);
  };
  stat(BY + 62, "#ff8a3d", "#b2420f", card.attack);
  stat(BY + 110, "#3fc27f", "#1d6e47", card.shield);

  // energy gem
  const gx = BX + BW / 2, gy = BY + 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, r = 20;
    const px2 = gx + Math.cos(a) * r, py2 = gy + Math.sin(a) * r;
    if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
  }
  ctx.closePath();
  const gg = ctx.createRadialGradient(gx - 5, gy - 6, 2, gx, gy, 22);
  gg.addColorStop(0, "#ffe6ff"); gg.addColorStop(0.5, "#e58cf5"); gg.addColorStop(1, "#9b3fd0");
  ctx.fillStyle = gg; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  label(ctx, String(card.cost), gx, gy + 1, 20, "#ffffff", "#7a2aa8", 4);

}

/* ---------- personal art (client/public/localArt, not part of the original game) ---------- */

// Positions inside the 290 x 415 art images.
const ART_W = 290, ART_H = 415;
const artUrl = (card: Card) => `${import.meta.env.BASE_URL}localArt/cards/${card.id}.png`;
const arts = new Map<string, Promise<HTMLImageElement | null>>();
/** The card's local art image, or null when the file is missing. */
export function loadArt(card: Card): Promise<HTMLImageElement | null> {
  if (!arts.has(card.id)) arts.set(card.id, new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = artUrl(card);
  }));
  return arts.get(card.id)!;
}
export const artKey = (card: Card) => `art:${card.id}`;
export { artUrl };

function artFace(ctx: CanvasRenderingContext2D, pen: Pen, card: Card, art: HTMLImageElement) {
  const k = BW / ART_W, top = BY + (BH - ART_H * k) / 2;
  const X = (x: number) => BX + x * k, Y = (y: number) => top + y * k;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  ctx.drawImage(art, BX, top, BW, ART_H * k);
  ctx.restore();
  // name in the ribbon
  let ns = 15;
  ctx.font = `bold ${ns}px ${FONT}`;
  while (ctx.measureText(card.name).width > BW - 44 && ns > 10) { ns -= 0.5; ctx.font = `bold ${ns}px ${FONT}`; }
  label(ctx, card.name, BX + BW / 2, Y(266), ns, "#16204a", "", 0);
  // effect icon in the notch
  const ix = X(38), iy = Y(347), c = CLASS_COLOR[card.class];
  ctx.fillStyle = hex(shade(c, -0.1)); ctx.beginPath(); ctx.arc(ix, iy, 13, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  rangeGlyph(pen, card.range, ix, iy);
  // effect text
  const tx = X(76), tw = X(272) - tx, boxTop = Y(302), boxBottom = Y(398);
  let fs = 14, lines: string[] = [];
  for (; fs >= 8.5; fs -= 0.5) {
    ctx.font = `bold ${fs}px ${FONT}`;
    lines = wrap(ctx, card.text, tw);
    if (lines.length * fs * 1.2 <= boxBottom - boxTop) break;
  }
  ctx.fillStyle = "#ffffff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const lh = fs * 1.2, mid = (boxTop + boxBottom) / 2, start = mid - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, tx, start + i * lh));
}

const urls = new Map<string, Promise<string>>();
/** An <img> of the card (PNG made once per card; keeps memory low in the 132-card explorer). */
export function cardImg(card: Card): HTMLImageElement {
  const img = new Image();
  img.alt = `${card.name}: ${card.text}`;
  img.className = "cardImg";
  img.width = CARD_CW; img.height = CARD_CH;
  if (!urls.has(card.id)) {
    urls.set(card.id, loadArt(card).then((art) => new Promise((ok) => cardCanvas(card, 2, art).toBlob((b) => ok(URL.createObjectURL(b!)), "image/png"))));
  }
  void urls.get(card.id)!.then((u) => { img.src = u; });
  return img;
}

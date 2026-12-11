// The drawing calls our art uses. Phaser.GameObjects.Graphics already has them;
// CanvasPen gives the same calls on a plain <canvas> (menu previews, card art textures).

export type Pt = { x: number; y: number };

export interface Pen {
  fillStyle(color: number, alpha?: number): unknown;
  lineStyle(width: number, color: number, alpha?: number): unknown;
  fillPoints(points: Pt[], closeShape?: boolean): unknown;
  strokePoints(points: Pt[], closeShape?: boolean): unknown;
  lineBetween(x1: number, y1: number, x2: number, y2: number): unknown;
  fillCircle(x: number, y: number, r: number): unknown;
  strokeCircle(x: number, y: number, r: number): unknown;
  fillEllipse(x: number, y: number, w: number, h: number): unknown;
  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): unknown;
  fillRect(x: number, y: number, w: number, h: number): unknown;
  beginPath(): unknown;
  arc(x: number, y: number, r: number, start: number, end: number, anticlockwise?: boolean): unknown;
  strokePath(): unknown;
}

const rgba = (c: number, a: number) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

export class CanvasPen implements Pen {
  private fill = "#000";
  private stroke = "#000";
  constructor(private ctx: CanvasRenderingContext2D) { ctx.lineCap = "round"; ctx.lineJoin = "round"; }
  fillStyle(color: number, alpha = 1) { this.fill = rgba(color, alpha); }
  lineStyle(width: number, color: number, alpha = 1) { this.ctx.lineWidth = width; this.stroke = rgba(color, alpha); }
  private path(points: Pt[], close: boolean) {
    const c = this.ctx;
    c.beginPath();
    points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    if (close) c.closePath();
  }
  fillPoints(points: Pt[], close = true) { this.path(points, close); this.ctx.fillStyle = this.fill; this.ctx.fill(); }
  strokePoints(points: Pt[], close = false) { this.path(points, close); this.ctx.strokeStyle = this.stroke; this.ctx.stroke(); }
  lineBetween(x1: number, y1: number, x2: number, y2: number) { const c = this.ctx; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = this.stroke; c.stroke(); }
  fillCircle(x: number, y: number, r: number) { const c = this.ctx; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = this.fill; c.fill(); }
  strokeCircle(x: number, y: number, r: number) { const c = this.ctx; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.strokeStyle = this.stroke; c.stroke(); }
  fillEllipse(x: number, y: number, w: number, h: number) { const c = this.ctx; c.beginPath(); c.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2); c.fillStyle = this.fill; c.fill(); }
  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) { this.fillPoints([{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }]); }
  fillRect(x: number, y: number, w: number, h: number) { this.ctx.fillStyle = this.fill; this.ctx.fillRect(x, y, w, h); }
  beginPath() { this.ctx.beginPath(); }
  arc(x: number, y: number, r: number, start: number, end: number, anticlockwise = false) { this.ctx.arc(x, y, r, start, end, anticlockwise); }
  strokePath() { this.ctx.strokeStyle = this.stroke; this.ctx.stroke(); }
}

/** A hi-dpi canvas of css size w x h with its origin moved to (ox, oy) and scaled by `scale`. */
export function makeCanvas(w: number, h: number, ox = 0, oy = 0, scale = 1, dpr = Math.max(2, Math.ceil(window.devicePixelRatio || 1))) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, ox * dpr, oy * dpr);
  return { canvas, ctx, pen: new CanvasPen(ctx), dpr };
}

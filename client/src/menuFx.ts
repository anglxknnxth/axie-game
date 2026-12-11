// Menu card sheen: a band of light sweeps across a hovered card, then follows the pointer (like the battle hand).
// A fixed overlay canvas over the card image, masked to the card's own shape and blended with "screen".
export function cardSheen(root: HTMLElement) {
  let cur: { img: HTMLImageElement; cv: HTMLCanvasElement; raf: number; t0: number; px: number } | null = null;

  const stop = () => {
    if (!cur) return;
    cancelAnimationFrame(cur.raf);
    cur.cv.remove();
    cur = null;
  };

  const frame = () => {
    if (!cur) return;
    const { img, cv } = cur;
    if (!img.isConnected) return stop();
    const r = img.getBoundingClientRect();
    // object-fit: contain may leave bars: draw where the picture really is
    const ratio = img.naturalWidth / img.naturalHeight;
    let w = r.width, h = r.height, x = r.left, y = r.top;
    if (w / h > ratio) { w = h * ratio; x += (r.width - w) / 2; } else { h = w / ratio; y += (r.height - h) / 2; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    Object.assign(cv.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    const c = cv.getContext("2d")!;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, W, H);
    c.drawImage(img, 0, 0, W, H);
    // first a sweep across, then the band rests where the pointer is
    const t = (performance.now() - cur.t0) / 650;
    const k = t < 1 ? -0.35 + t * 1.7 : 0.15 + cur.px * 0.7;
    const cx = k * W, band = W * 0.22;
    const g = c.createLinearGradient(cx - band, -H * 0.1, cx + band, H * 0.25);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.45, "rgba(255,255,255,0.05)");
    g.addColorStop(0.5, `rgba(255,255,255,${t < 1 ? 0.55 : 0.32})`);
    g.addColorStop(0.58, "rgba(255,255,255,0.08)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.globalCompositeOperation = "source-in";
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    cur.raf = requestAnimationFrame(frame);
  };

  root.addEventListener("pointerover", (e) => {
    const img = (e.target as HTMLElement).closest?.("img.cardImg") as HTMLImageElement | null;
    if (!img || cur?.img === img || !img.complete || !img.naturalWidth) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    stop();
    const cv = document.createElement("canvas");
    Object.assign(cv.style, { position: "fixed", pointerEvents: "none", zIndex: "50", mixBlendMode: "screen" });
    document.body.append(cv);
    cur = { img, cv, raf: 0, t0: performance.now(), px: 0.5 };
    frame();
  });
  root.addEventListener("pointermove", (e) => {
    if (!cur) return;
    const r = cur.img.getBoundingClientRect();
    cur.px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  });
  root.addEventListener("pointerout", (e) => {
    if (cur && !cur.img.contains(e.relatedTarget as Node | null)) stop();
  });
}

// Projectile / debris shapes drawn once into textures ("s:<name>"). All point to the right (+x),
// so a projectile is rotated to its flight direction. White shapes are tinted at use.
import Phaser from "phaser";

type G = Phaser.GameObjects.Graphics;
type Draw = (g: G) => void;

const P = (x: number, y: number) => ({ x, y });

const SHAPES: Record<string, [number, number, Draw]> = {
  arrow: [64, 20, (g) => {
    g.fillStyle(0xd94040); g.fillTriangle(0, 3, 12, 10, 0, 17); g.fillTriangle(6, 3, 16, 10, 6, 17);
    g.fillStyle(0x8b5a2b); g.fillRect(8, 8, 44, 4);
    g.fillStyle(0xdfe6ee); g.fillTriangle(50, 2, 64, 10, 50, 18);
    g.lineStyle(2, 0x6a7380); g.strokeTriangle(50, 2, 64, 10, 50, 18);
  }],
  heartArrow: [80, 36, (g) => {
    g.fillStyle(0xffffff); g.fillTriangle(0, 8, 14, 18, 0, 28); g.fillTriangle(8, 8, 20, 18, 8, 28);
    g.fillStyle(0xf3d9c8); g.fillRect(10, 16, 44, 4);
    g.fillStyle(0xe8335f); g.fillCircle(56, 11, 9); g.fillCircle(56, 25, 9); g.fillTriangle(50, 3, 50, 33, 78, 18);
    g.fillStyle(0xff9ab5); g.fillCircle(55, 9, 3.5);
  }],
  feather: [48, 16, (g) => {
    g.fillStyle(0xffffff); g.fillEllipse(26, 8, 40, 13);
    g.lineStyle(2, 0xbbbbbb); g.lineBetween(2, 8, 46, 8);
  }],
  quill: [72, 22, (g) => {
    g.fillStyle(0x9b6a3a); g.fillEllipse(34, 11, 56, 18);
    g.fillStyle(0x5a3a1e); g.fillEllipse(54, 11, 18, 14);
    g.lineStyle(2, 0xf2e2c8); g.lineBetween(0, 11, 70, 11);
    g.lineStyle(1, 0x6b4423); for (let i = 0; i < 8; i++) g.lineBetween(12 + i * 6, 11, 8 + i * 6, 3 + (i % 2) * 2);
  }],
  carrot: [58, 22, (g) => {
    g.fillStyle(0x6cc644); g.fillTriangle(0, 2, 14, 11, 2, 11); g.fillTriangle(0, 20, 14, 11, 2, 11); g.fillTriangle(0, 11, 16, 8, 16, 14);
    g.fillStyle(0xff8c1a); g.fillTriangle(12, 2, 12, 20, 58, 11);
    g.lineStyle(2, 0xd96a00); g.lineBetween(22, 7, 26, 9); g.lineBetween(32, 14, 36, 12); g.lineBetween(42, 9, 45, 10);
  }],
  nut: [26, 28, (g) => {
    g.fillStyle(0xb5773a); g.fillEllipse(13, 17, 20, 20);
    g.fillStyle(0x6b4423); g.fillEllipse(13, 8, 24, 10); g.fillRect(12, 0, 3, 5);
  }],
  bubble: [34, 34, (g) => {
    g.fillStyle(0xffffff, 0.25); g.fillCircle(17, 17, 15);
    g.lineStyle(2.5, 0xffffff, 0.95); g.strokeCircle(17, 17, 15);
    g.fillStyle(0xffffff, 0.95); g.fillEllipse(11, 10, 8, 5);
  }],
  spike: [42, 14, (g) => { g.fillStyle(0xffffff); g.fillTriangle(0, 1, 42, 7, 0, 13); g.fillStyle(0xdddddd); g.fillTriangle(0, 7, 42, 7, 0, 13); }],
  leaf: [32, 16, (g) => {
    g.fillStyle(0xffffff); g.fillPoints([P(0, 8), P(10, 1), P(24, 2), P(32, 8), P(24, 14), P(10, 15)], true);
    g.lineStyle(1.5, 0xcccccc); g.lineBetween(2, 8, 30, 8);
  }],
  seed: [20, 12, (g) => { g.fillStyle(0x3a2a1a); g.fillEllipse(10, 6, 20, 11); g.fillStyle(0x7a6040); g.fillEllipse(13, 4, 6, 3); }],
  pea: [16, 16, (g) => { g.fillStyle(0x7cd94a); g.fillCircle(8, 8, 7); g.fillStyle(0xc8f5a0); g.fillCircle(6, 5, 2.5); }],
  stinger: [46, 14, (g) => {
    g.fillStyle(0x6bbf3a); g.fillTriangle(0, 1, 46, 7, 0, 13);
    g.fillStyle(0x3f7d1e); g.fillRect(6, 3, 3, 8); g.fillRect(16, 4, 3, 6);
  }],
  egg: [28, 34, (g) => { g.fillStyle(0xfff6dc); g.fillEllipse(14, 18, 24, 30); g.fillStyle(0xffffff); g.fillEllipse(9, 11, 6, 8); }],
  envelope: [34, 24, (g) => {
    g.fillStyle(0xfff3d6); g.fillRect(1, 1, 32, 22);
    g.lineStyle(2, 0xa07850); g.strokeRect(1, 1, 32, 22); g.lineBetween(1, 1, 17, 13); g.lineBetween(33, 1, 17, 13);
    g.fillStyle(0xd9304a); g.fillCircle(17, 13, 3.5);
  }],
  note: [22, 28, (g) => {
    g.fillStyle(0xffffff); g.fillEllipse(7, 22, 13, 9); g.fillRect(11, 2, 3, 21);
    g.fillTriangle(11, 2, 22, 7, 14, 10);
  }],
  bee: [30, 24, (g) => {
    g.fillStyle(0xffffff, 0.8); g.fillEllipse(12, 5, 12, 9); g.fillEllipse(18, 5, 10, 8);
    g.fillStyle(0xffcf2e); g.fillEllipse(15, 14, 26, 16);
    g.fillStyle(0x2b2b2b); g.fillRect(10, 7, 3, 14); g.fillRect(17, 7, 3, 14); g.fillTriangle(1, 14, 5, 11, 5, 17);
  }],
  rock: [28, 26, (g) => {
    g.fillStyle(0xffffff); g.fillPoints([P(3, 10), P(10, 2), P(21, 3), P(27, 12), P(23, 23), P(9, 25), P(1, 18)], true);
    g.fillStyle(0xcfcfcf); g.fillPoints([P(14, 14), P(27, 12), P(23, 23), P(9, 25)], true);
  }],
  jar: [28, 32, (g) => {
    g.fillStyle(0xc8784a); g.fillEllipse(14, 19, 26, 24); g.fillRect(8, 2, 12, 8);
    g.fillStyle(0x8a4a2a); g.fillRect(6, 1, 16, 4);
    g.lineStyle(2, 0xf2c79a); g.lineBetween(4, 18, 24, 18);
  }],
  blob: [30, 26, (g) => {
    g.fillStyle(0xffffff); g.fillCircle(14, 13, 10); g.fillCircle(21, 9, 6); g.fillCircle(7, 17, 6); g.fillCircle(22, 18, 5);
    g.fillStyle(0xffffff, 0.6); g.fillCircle(10, 9, 3);
  }],
  cake: [32, 30, (g) => {
    g.fillStyle(0xfff3e0); g.fillTriangle(2, 28, 30, 28, 30, 6);
    g.fillStyle(0xff9ab5); g.fillRect(2, 24, 28, 4);
    g.fillStyle(0xe8233f); g.fillCircle(25, 7, 6); g.fillStyle(0x6cc644); g.fillTriangle(22, 1, 28, 1, 25, 4);
  }],
  turnip: [40, 32, (g) => {
    g.fillStyle(0x6cc644); g.fillEllipse(8, 8, 16, 7); g.fillEllipse(8, 24, 16, 7); g.fillEllipse(6, 16, 14, 6);
    g.fillStyle(0xf6e8f0); g.fillCircle(24, 16, 12);
    g.fillStyle(0xd94f9a); g.fillEllipse(19, 16, 12, 22);
    g.fillStyle(0xf6e8f0); g.fillTriangle(30, 10, 30, 22, 40, 16);
  }],
  swordfin: [66, 20, (g) => {
    g.fillStyle(0x3f9e6a); g.fillRect(0, 7, 12, 6);
    g.fillStyle(0x8af0b8); g.fillTriangle(10, 1, 10, 19, 66, 10);
    g.fillStyle(0xd9ffe8); g.fillTriangle(12, 9, 12, 12, 60, 10);
  }],
  dart: [42, 14, (g) => {
    g.fillStyle(0xff8a3d); g.fillTriangle(0, 0, 12, 7, 0, 14);
    g.fillStyle(0xf2e0c0); g.fillRect(8, 5, 22, 4);
    g.fillStyle(0xd9304a); g.fillTriangle(28, 2, 42, 7, 28, 12);
  }],
  hook: [26, 36, (g) => {
    g.lineStyle(4, 0xc9ccd6); g.beginPath(); g.moveTo(16, 0); g.lineTo(16, 24); g.arc(10, 24, 6, 0, Math.PI, false); g.strokePath();
    g.fillStyle(0xc9ccd6); g.fillTriangle(1, 24, 7, 24, 4, 16);
  }],
  slipper: [60, 32, (g) => {
    g.fillStyle(0xf08a3c); g.fillEllipse(30, 17, 58, 28);
    g.fillStyle(0xffd9a8); g.fillEllipse(32, 17, 46, 18);
    g.fillStyle(0xd9304a); g.fillEllipse(40, 17, 22, 10);
  }],
  spineBall: [36, 36, (g) => {
    g.fillStyle(0x5a4a8a);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.fillTriangle(18 + Math.cos(a - 0.25) * 10, 18 + Math.sin(a - 0.25) * 10, 18 + Math.cos(a) * 18, 18 + Math.sin(a) * 18, 18 + Math.cos(a + 0.25) * 10, 18 + Math.sin(a + 0.25) * 10); }
    g.fillStyle(0x3a2e5c); g.fillCircle(18, 18, 11); g.fillStyle(0x8f7ad0); g.fillCircle(14, 14, 3);
  }],
  fish: [36, 18, (g) => {
    g.fillStyle(0x7fc8ff); g.fillEllipse(20, 9, 26, 14); g.fillTriangle(0, 1, 10, 9, 0, 17);
    g.fillStyle(0x1b2433); g.fillCircle(28, 7, 2);
  }],
  kiss: [30, 20, (g) => {
    g.fillStyle(0x8a1f5a); g.fillEllipse(9, 7, 16, 10); g.fillEllipse(21, 7, 16, 10); g.fillEllipse(15, 14, 26, 11);
    g.lineStyle(2, 0x4a0e30); g.lineBetween(3, 10, 27, 10);
  }],
  eye: [32, 20, (g) => {
    g.fillStyle(0xffffff); g.fillEllipse(16, 10, 30, 16);
    g.fillStyle(0xe0233f); g.fillCircle(16, 10, 6); g.fillStyle(0x1b1530); g.fillCircle(16, 10, 3);
  }],
  skull: [26, 26, (g) => {
    g.fillStyle(0xffffff); g.fillCircle(13, 11, 10); g.fillRect(7, 16, 12, 8);
    g.fillStyle(0x1b1530); g.fillCircle(9, 11, 3); g.fillCircle(17, 11, 3); g.fillRect(10, 20, 2, 4); g.fillRect(14, 20, 2, 4);
  }],
  card: [22, 30, (g) => { g.fillStyle(0xf6e6c6); g.fillRoundedRect(1, 1, 20, 28, 3); g.fillStyle(0x8a5a3a); g.fillRoundedRect(4, 4, 14, 12, 2); }],
  coin: [20, 20, (g) => {
    g.fillStyle(0xd99a00); g.fillCircle(10, 10, 9); g.fillStyle(0xffd84a); g.fillCircle(10, 10, 7);
    g.fillStyle(0xfff4b0); g.fillCircle(8, 7, 2.5);
  }],
  chip: [8, 12, (g) => { g.fillStyle(0xffffff); g.fillRect(0, 0, 8, 12); }],
  flake: [20, 14, (g) => { g.fillStyle(0xffffff); g.fillPoints([P(0, 7), P(10, 0), P(20, 7), P(10, 14)], true); }],
  shard: [22, 14, (g) => { g.fillStyle(0xffffff); g.fillTriangle(0, 0, 22, 6, 4, 14); }],
  drop: [18, 14, (g) => { g.fillStyle(0xffffff); g.fillCircle(7, 7, 6.5); g.fillTriangle(7, 1, 7, 13, 18, 7); }],
  pompom: [28, 28, (g) => {
    g.fillStyle(0x8fd94a); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.fillCircle(14 + Math.cos(a) * 8, 14 + Math.sin(a) * 8, 6); }
    g.fillCircle(14, 14, 9); g.fillStyle(0xd8ffb0); g.fillCircle(10, 10, 3);
  }],
  balloon: [30, 40, (g) => {
    g.lineStyle(1.5, 0xffffff); g.lineBetween(15, 28, 13, 40);
    g.fillStyle(0xff4d4d); g.fillEllipse(15, 14, 26, 28); g.fillTriangle(12, 30, 18, 30, 15, 26);
    g.fillStyle(0xffb3b3); g.fillEllipse(10, 8, 6, 9);
  }],
  fuzz: [32, 30, (g) => {
    g.fillStyle(0x3c3a30); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillCircle(16 + Math.cos(a) * 11, 15 + Math.sin(a) * 10, 5); }
    g.fillCircle(16, 15, 11); g.fillStyle(0xffffff); g.fillCircle(19, 13, 3); g.fillCircle(25, 13, 3);
    g.fillStyle(0x000000); g.fillCircle(20, 13, 1.5); g.fillCircle(26, 13, 1.5);
  }],
  // energy gem (tinted): a cut diamond with a bright facet
  gem: [24, 30, (g) => {
    g.fillStyle(0xd8d8d8); g.fillPoints([P(12, 0), P(24, 11), P(12, 30), P(0, 11)], true);
    g.fillStyle(0xffffff); g.fillPoints([P(12, 0), P(18, 11), P(12, 30), P(6, 11)], true);
    g.fillStyle(0xffffff, 0.9); g.fillTriangle(6, 11, 12, 2, 9, 11);
  }],
  plus: [20, 20, (g) => { g.fillStyle(0xffffff); g.fillRoundedRect(7, 0, 6, 20, 3); g.fillRoundedRect(0, 7, 20, 6, 3); }],
  lock: [26, 32, (g) => {
    g.lineStyle(4, 0xffffff); g.beginPath(); g.arc(13, 13, 8, Math.PI, 0); g.strokePath(); g.lineBetween(5, 13, 5, 16); g.lineBetween(21, 13, 21, 16);
    g.fillStyle(0xffffff); g.fillRoundedRect(1, 14, 24, 17, 4);
    g.fillStyle(0x9a9a9a); g.fillCircle(13, 21, 3); g.fillRect(12, 21, 2, 6);
  }],
  chevron: [22, 18, (g) => { g.fillStyle(0xffffff); g.fillPoints([P(0, 18), P(11, 4), P(22, 18), P(22, 12), P(11, 0), P(0, 12)], true); }],
  teeth: [70, 16, (g) => {
    g.fillStyle(0xffffff); g.fillRect(0, 0, 70, 5);
    for (let i = 0; i < 7; i++) g.fillTriangle(i * 10, 4, i * 10 + 10, 4, i * 10 + 5, 16);
  }],
  log: [62, 24, (g) => {
    g.fillStyle(0x9b6a3a); g.fillRect(6, 3, 52, 18); g.fillStyle(0xd9a46a); g.fillEllipse(58, 12, 10, 18);
    g.lineStyle(1.5, 0x6b4423); g.strokeEllipse(58, 12, 5, 9); g.lineBetween(10, 8, 50, 8); g.lineBetween(14, 16, 54, 16);
  }],
};

export const SHAPE_NAMES = Object.keys(SHAPES);

/** Generate every shape texture once per game. */
export function makeShapes(scene: Phaser.Scene) {
  for (const [name, [w, h, draw]] of Object.entries(SHAPES)) {
    const key = `s:${name}`;
    if (scene.textures.exists(key)) continue;
    const g = scene.make.graphics({}, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  }
}

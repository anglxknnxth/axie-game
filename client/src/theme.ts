import type { CardClass, StatusId } from "@game/engine";

export const CLASS_COLOR: Record<CardClass, number> = {
  aquatic: 0x3fc5e8,
  beast: 0xffb347,
  bird: 0xff8fb1,
  bug: 0xe0533d,
  plant: 0x7ccf4d,
  reptile: 0xb48bd6,
  dawn: 0xbfe3ff,
  dusk: 0x2e8b8b,
  mech: 0x9aa5b1,
};

export const CLASS_LABEL: Record<CardClass, string> = {
  aquatic: "Aquatic", beast: "Beast", bird: "Bird", bug: "Bug", plant: "Plant", reptile: "Reptile", dawn: "Dawn", dusk: "Dusk", mech: "Mech",
};

export const STATUS_LABEL: Record<StatusId, string> = {
  attackUp: "ATK+", moraleUp: "MOR+", speedUp: "SPD+",
  attackDown: "ATK-", moraleDown: "MOR-", speedDown: "SPD-",
  aroma: "Aroma", stench: "Stench", chill: "Chill", fear: "Fear", stun: "Stun", fragile: "Fragile",
  jinx: "Jinx", lethal: "Lethal", sleep: "Sleep", poison: "Poison", healBlock: "No Heal",
};

export const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

export function shade(color: number, amount: number): number {
  const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

export const FONT = "'Trebuchet MS', 'Segoe UI', sans-serif";

/** Battle screen colors (HUD and team colors). */
export const BATTLE = {
  ally: 0x2f8ae6,
  foe: 0xe0457b,
  panel: 0x1b2433,
  ink: 0x1b1530,
  gold: 0xffe27a,
  energy: { liquid: 0xe86a10, surface: 0xffb04a, glass: 0xffe2a8, rim: 0x7a3a06 },
  hp: { high: 0x8ee04a, mid: 0xffd34d, low: 0xff5a5a, ghost: 0xfff2e0, healGhost: 0xb8ffc8, track: 0x3b4456 },
};

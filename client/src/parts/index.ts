// Lookup of every part drawing, keyed by card id (data/cards.json `id`), so renaming a card or part name never breaks the art. Unknown ids return false (the caller falls back to the old shapes).
import type { Part } from "@game/engine";
import { aquatic } from "./aquatic";
import { beast } from "./beast";
import { bird } from "./bird";
import { bug } from "./bug";
import { EAR_BY_CLASS, EARS, EYE_BY_CLASS, EYES, socket } from "./faces";
import type { C, ClassParts } from "./ink";
import { plant } from "./plant";
import { reptile } from "./reptile";

const ALL: ClassParts[] = [aquatic, beast, bird, bug, plant, reptile];
const BY_NAME = new Map<string, (c: C) => void>();
for (const cp of ALL) for (const part of ["horn", "back", "tail", "mouth"] as const) for (const [name, draw] of Object.entries(cp[part])) BY_NAME.set(`${part}:${name}`, draw);

export function drawPart(c: C, part: Part, name: string): boolean {
  const d = BY_NAME.get(`${part}:${name}`);
  if (!d) return false;
  d(c);
  return true;
}

export function drawEye(c: C, name: string | undefined, cls: string, skin = 0x888888) {
  socket(c, skin);
  (EYES[name ?? ""] ?? EYES[EYE_BY_CLASS[cls] ?? "Bubble Eyes"]!)(c);
}

export function drawEar(c: C, name: string | undefined, cls: string) {
  (EARS[name ?? ""] ?? EARS[EAR_BY_CLASS[cls] ?? "Pointy Ears"]!)(c);
}

/** Every drawable name (atlas / checks). */
export const PART_NAMES = [...BY_NAME.keys()];
export { EARS, EYES };

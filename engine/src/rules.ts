// Every tunable number in one place (see docs/GAME_DESIGN.md). Tune here after playtesting.
import type { CardClass } from "./cards";
import type { CritterDef, Stats } from "./types";

export const RULES = {
  startEnergy: 3,
  energyPerRound: 2,
  maxEnergy: 10,
  startDraw: 6,
  drawPerRound: 3,
  maxCardsPerCritter: 4,
  sameClassBonus: 1.1,
  secretClassBonus: 1.075,
  advantage: 1.15,
  disadvantage: 0.85,
  buffStep: 0.2, // Attack/Speed/Morale +/- per stack
  critMoraleDivisor: 457,
  critMultiplier: 2,
  poisonPerStack: 2,
  // Classic: enters Last Stand if the killing blow's overflow <= HP left before the blow x Morale / 100
  // ticks by Morale: 1, then 2 above 31, 3 at 52+, 4 at 62+, 5 at 71+
  lastStandTickSteps: [[71, 5], [62, 4], [52, 3], [32, 2]] as [number, number][],
  lastStandTickOnPlay: 1,
  lastStandTickOnHit: 2,
  lastStandTickOnRoundEnd: 1,
  bloodMoonRound: 10,
  bloodMoonDamage: 50, // at the end of round 10 (Classic community guides)
  bloodMoonGrowth: 30, // + this every round after: 50, 80, 110...
  maxRounds: 30, // hard stop -> draw
} as const;

const BASE: Record<CardClass, Stats> = {
  aquatic: { hp: 39, speed: 39, skill: 35, morale: 27 },
  beast: { hp: 31, speed: 35, skill: 31, morale: 43 },
  bird: { hp: 27, speed: 43, skill: 35, morale: 35 },
  bug: { hp: 35, speed: 31, skill: 35, morale: 39 },
  plant: { hp: 43, speed: 31, skill: 31, morale: 35 },
  reptile: { hp: 39, speed: 35, skill: 31, morale: 35 },
  dawn: { hp: 35, speed: 39, skill: 39, morale: 27 },
  dusk: { hp: 43, speed: 39, skill: 27, morale: 31 },
  mech: { hp: 31, speed: 39, skill: 43, morale: 27 },
};

const PART_BONUS: Partial<Record<CardClass, Partial<Stats>>> = {
  aquatic: { speed: 3, hp: 1 },
  beast: { morale: 3, speed: 1 },
  bird: { speed: 3, morale: 1 },
  bug: { morale: 3, hp: 1 },
  plant: { hp: 3, morale: 1 },
  reptile: { hp: 3, speed: 1 },
};

const GROUP: Record<CardClass, "A" | "B" | "C"> = {
  reptile: "A", plant: "A", dusk: "A",
  aquatic: "B", bird: "B", dawn: "B",
  beast: "C", bug: "C", mech: "C",
};
const BEATS = { A: "B", B: "C", C: "A" } as const;
const SECRET_PARENTS: Partial<Record<CardClass, CardClass[]>> = {
  dusk: ["reptile", "aquatic"],
  dawn: ["plant", "bird"],
  mech: ["beast", "bug"],
};

/** Decision: final stats = class base + bonus of all 6 parts (pure = 164 total). */
export function critterStats(def: CritterDef, partClasses: CardClass[]): Stats {
  const s = { ...BASE[def.bodyClass] };
  for (const pc of [def.eyes.class, def.ears.class, ...partClasses]) {
    const b = PART_BONUS[pc] ?? {};
    for (const k of Object.keys(b) as (keyof Stats)[]) s[k] += b[k]!;
  }
  return s;
}

export const maxHpOf = (s: Stats) => 150 + s.hp * 6;

export function classMultiplier(cardClass: CardClass, defenderClass: CardClass): number {
  const a = GROUP[cardClass], d = GROUP[defenderClass];
  if (BEATS[a] === d) return RULES.advantage;
  if (BEATS[d] === a) return RULES.disadvantage;
  return 1;
}

export function sameClassMultiplier(cardClass: CardClass, bodyClass: CardClass): number {
  if (cardClass === bodyClass) return RULES.sameClassBonus;
  if (SECRET_PARENTS[bodyClass]?.includes(cardClass)) return RULES.secretClassBonus;
  return 1;
}

export const comboMultiplier = (skill: number) => 1 + ((skill * 0.55 - 12.25) / 100) * 0.985;

/** Last Stand ticks for a Morale value (Classic thresholds). */
export const lastStandTicks = (morale: number) => RULES.lastStandTickSteps.find(([m]) => morale >= m)?.[1] ?? 1;

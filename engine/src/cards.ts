// Card data model. Source of truth: data/cards.json. Engine reads `effects`; `text` is for the UI only.

export const CLASSES = ["aquatic", "beast", "bird", "bug", "plant", "reptile", "dawn", "dusk", "mech"] as const;
export type CardClass = (typeof CLASSES)[number];
export type Part = "mouth" | "horn" | "back" | "tail";
export type Range = "melee" | "ranged" | "support"; // support = never attacks. Any card with 0 attack deals no hit.

/**
 * When an effect fires.
 * attack      while computing this card's attack (damage mult, targeting, strikes, crit)
 * play        when the card resolves, before its attack
 * hit         after each strike of this card lands
 * struck      this Critter is hit by an enemy card this round
 * shieldBreak this Critter's shield breaks this round (the breaker is the "attacker")
 * teamCrit    any teammate (or self) lands a critical hit this round
 * turn        after every action in the round (any Critter)
 * round       passive, active the whole round the card is played
 * roundEnd    end of the round
 */
export const TRIGGERS = ["attack", "play", "hit", "struck", "shieldBreak", "teamCrit", "turn", "round", "roundEnd"] as const;
export type Trigger = (typeof TRIGGERS)[number];

export const STATUSES = [
  "attackUp", "moraleUp", "speedUp",
  "attackDown", "moraleDown", "speedDown",
  "aroma", "stench", "chill", "fear", "stun", "fragile", "jinx", "lethal", "sleep", "poison",
  "healBlock",
] as const;
export type StatusId = (typeof STATUSES)[number];
export const BUFFS: readonly StatusId[] = ["attackUp", "moraleUp", "speedUp"];

export type Who = "self" | "target" | "team" | "attacker" | "adjacent" | "frontline";
export type TargetState = "debuffed" | "buffed" | "shielded" | "poisoned" | "lastStand" | "idle" | "faster";
export type TargetRule = "fastest" | "furthest" | "skipClosest" | "skipLastStand" | "injured" | "lowestShield" | "idle" | { class: CardClass };

export type CardMatch = { class?: CardClass; family?: string; count: number };

/** All keys inside one condition object must hold; all conditions in `if` must hold. */
export type Condition = {
  combo?: number; // cards this Critter plays this round, this one included
  comboWith?: CardMatch; // other cards of this Critter this round
  chain?: boolean; // a teammate plays a card of the same class this round
  chainWith?: CardMatch; // teammates' cards this round
  selfHpBelow?: number; // fraction of max HP
  selfLastStand?: boolean;
  anyLastStand?: boolean;
  selfDebuffed?: boolean;
  shieldBroken?: boolean;
  shieldIntact?: boolean;
  hasTeammates?: boolean;
  frontAlly?: boolean;
  enemiesAtLeast?: number;
  actsFirst?: boolean;
  actsLast?: boolean;
  roundAfter?: number;
  target?: TargetState;
  targetClass?: CardClass[];
  attackerClass?: CardClass[];
};

export type Action = {
  damage?: number;
  damagePerAlly?: { class: CardClass; value: number };
  strikes?: number;
  target?: TargetRule;
  ignoreShield?: boolean;
  critChance?: number;
  guaranteedCrit?: boolean;
  critDamage?: number;
  noLastStand?: boolean;
  bonusFromShield?: number; // extra damage = pct x shield gained at round start
  guaranteedLastStand?: boolean;
  status?: { id: StatusId; to: Who; rounds?: number; turns?: number; stacks?: number; locked?: boolean };
  gainEnergy?: number;
  stealEnergy?: number;
  destroyEnergy?: number;
  draw?: number;
  discardEnemy?: number;
  heal?: { amount: number; to: "self" | "frontline"; perPart?: string };
  lifesteal?: number;
  selfDamage?: { maxHpPct: number };
  shield?: { pct?: number; flat?: number; of?: "card" | "current" | "damage"; to: "self" | "adjacent"; per?: "selfDebuff" };
  reflect?: { pct: number; range: "melee" | "ranged" };
  cleanse?: "self" | "frontline";
  transferDebuffs?: boolean;
  disable?: { what: Part | "melee" | "ranged"; to: "target" | "attacker"; rounds: number };
  endLastStand?: "self" | "target";
  actFirst?: boolean;
  damageTaken?: number;
  critImmune?: boolean;
  untargetableBy?: CardClass[]; // attacker body classes
  blockOverflow?: boolean;
};

export type Effect = { on: Trigger; if?: Condition[]; do: Action[]; once?: boolean };

export type Card = {
  id: string;
  name: string;
  class: CardClass;
  cost: number;
  attack: number;
  shield: number;
  part: Part;
  partName: string;
  range: Range;
  family?: string;
  /** Still works when the critter is Feared or Stunned (the card is not missed). */
  alwaysWorks?: boolean;
  text: string;
  effects: Effect[];
};

const CONDITION_KEYS = new Set<string>([
  "combo", "comboWith", "chain", "chainWith", "selfHpBelow", "selfLastStand", "selfDebuffed", "anyLastStand", "shieldBroken",
  "shieldIntact", "hasTeammates", "frontAlly", "enemiesAtLeast", "actsFirst", "actsLast", "roundAfter",
  "target", "targetClass", "attackerClass",
]);
const ACTION_KEYS = new Set<string>([
  "damage", "damagePerAlly", "strikes", "target", "ignoreShield", "critChance", "guaranteedCrit", "critDamage",
  "noLastStand", "bonusFromShield", "guaranteedLastStand", "status", "gainEnergy", "stealEnergy", "destroyEnergy", "draw", "discardEnemy", "heal",
  "lifesteal", "selfDamage", "shield", "reflect", "cleanse", "transferDebuffs", "disable", "endLastStand",
  "actFirst", "damageTaken", "critImmune", "untargetableBy", "blockOverflow",
]);

/** Returns a list of problems; empty means the card data is usable by the engine. */
export function validateCards(cards: Card[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const families = new Map<string, number>();
  for (const c of cards) {
    const at = `card ${c.id}`;
    if (ids.has(c.id)) errors.push(`${at}: duplicate id`);
    ids.add(c.id);
    if (!CLASSES.includes(c.class)) errors.push(`${at}: bad class ${c.class}`);
    if (!["mouth", "horn", "back", "tail"].includes(c.part)) errors.push(`${at}: bad part ${c.part}`);
    if (!["melee", "ranged", "support"].includes(c.range)) errors.push(`${at}: bad range ${c.range}`);
    if (c.range === "support" && c.attack !== 0) errors.push(`${at}: support cards must have 0 attack`);
    if (c.family) families.set(c.family, (families.get(c.family) ?? 0) + 1);
    for (const e of c.effects) {
      if (!TRIGGERS.includes(e.on)) errors.push(`${at}: bad trigger ${e.on}`);
      if (!e.do.length) errors.push(`${at}: effect with no actions`);
      for (const cond of e.if ?? []) for (const k of Object.keys(cond)) if (!CONDITION_KEYS.has(k)) errors.push(`${at}: unknown condition ${k}`);
      for (const a of e.do) {
        for (const k of Object.keys(a)) if (!ACTION_KEYS.has(k)) errors.push(`${at}: unknown action ${k}`);
        if (a.status && !STATUSES.includes(a.status.id)) errors.push(`${at}: unknown status ${a.status.id}`);
      }
    }
  }
  for (const c of cards) for (const e of c.effects) for (const cond of e.if ?? []) {
    const fam = cond.comboWith?.family ?? cond.chainWith?.family;
    if (fam && !families.has(fam)) errors.push(`card ${c.id}: family ${fam} has no cards`);
  }
  return errors;
}

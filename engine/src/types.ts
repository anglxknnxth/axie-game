import type { Card, CardClass, Part, StatusId } from "./cards";

export type TeamId = 0 | 1;
export type StatPart = { class: CardClass; name?: string; family?: string }; // eyes/ears: stats only (data/statParts.json)

/** What a player builds: body class, eyes/ears (stats only) and the 4 card parts. */
export type CritterDef = {
  name: string;
  bodyClass: CardClass;
  eyes: StatPart;
  ears: StatPart;
  cards: Record<Part, string>; // card id per card-giving part
  row: 0 | 1 | 2; // 0 top, 1 middle, 2 bottom
  col: 0 | 1 | 2; // 0 front, 2 back
};
export type TeamDef = { name: string; critters: [CritterDef, CritterDef, CritterDef] };

export type Stats = { hp: number; speed: number; skill: number; morale: number };

export type Status = { stacks: number; rounds: number | null; locked?: boolean };

export type Critter = {
  id: string; // "0-1" = team 0, slot 1
  team: TeamId;
  slot: number;
  def: CritterDef;
  stats: Stats;
  maxHp: number;
  hp: number;
  shield: number;
  roundShield: number; // shield gained at round start
  alive: boolean;
  lastStand: number; // ticks left, 0 = not in Last Stand
  statuses: Partial<Record<StatusId, Status>>;
  disabled: { what: Part | "melee" | "ranged"; round: number }[];
  // per-round
  played: CardInstance[];
  target?: string; // locked target for this round: every card of this critter hits it until it falls
  shieldBroke: boolean;
  noLastStand: boolean;
  once: Set<string>; // "uid:effectIndex" already fired this round
};

export type CardInstance = { uid: number; cardId: string; owner: string };

export type TeamState = {
  id: TeamId;
  name: string;
  energy: number;
  deck: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
};

/** Cards per critter id, in play order. */
export type Plan = Record<string, number[]>;

export type BattleEvent =
  | { t: "roundStart"; round: number; energy: [number, number] }
  | { t: "draw"; team: TeamId; count: number }
  | { t: "discard"; team: TeamId; uid: number }
  | { t: "energy"; team: TeamId; delta: number; energy: number; reason: string }
  | { t: "shield"; critter: string; amount: number; total: number }
  | { t: "act"; critter: string; card: string; uid: number }
  | { t: "miss"; critter: string; target?: string; reason: "fear" | "stun" | "noTarget" }
  // a critter picks its target for the round: reason = "closest", "aroma", "stench" or the card's target rule
  | { t: "target"; critter: string; target: string; reason: string; card: string }
  | { t: "hit"; critter: string; target: string; card: string; damage: number; shieldDamage: number; crit: boolean; hp: number; shield: number }
  | { t: "heal"; critter: string; amount: number; hp: number }
  | { t: "selfDamage"; critter: string; amount: number; hp: number }
  | { t: "poison"; critter: string; amount: number; hp: number }
  | { t: "reflect"; critter: string; target: string; damage: number; hp: number }
  | { t: "status"; critter: string; id: StatusId; stacks: number; removed?: boolean; used?: boolean } // used = a stack was spent (Fear, Stun, Sleep...)
  | { t: "cleanse"; critter: string }
  | { t: "disable"; critter: string; what: string; round: number }
  | { t: "lastStand"; critter: string; ticks: number }
  | { t: "death"; critter: string }
  | { t: "bloodMoon"; damage: number }
  | { t: "roundEnd"; round: number }
  | { t: "win"; team: TeamId | null };

export type Battle = {
  seed: number;
  rng: () => number;
  order: string[]; // acting order this round
  round: number;
  teams: [TeamState, TeamState];
  critters: Critter[];
  cards: Map<string, Card>;
  nextUid: number;
  winner: TeamId | null | undefined; // undefined = ongoing, null = draw
  log: BattleEvent[];
};

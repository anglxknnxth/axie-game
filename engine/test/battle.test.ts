import { describe, expect, it } from "vitest";
import data from "../../data/cards.json";
import testNames from "./testNames.json"; // test label -> card id
import { createBattle, critter, resolveRound, startRound } from "../src/battle";
import type { Card, CardClass, Part } from "../src/cards";
import { randomPlan, randomTeam } from "../src/randomPlay";
import { createRng } from "../src/rng";
import { RULES, critterStats, maxHpOf, lastStandTicks } from "../src/rules";
import type { Battle, CritterDef, Plan, TeamDef } from "../src/types";

const cards = data.cards as Card[];
const byName = (n: string) => cards.find((c) => c.id === (testNames as Record<string, string>)[n])!;
const plain = (cls: CardClass, part: Part) => cards.find((c) => c.class === cls && c.part === part)!.id;

function pure(cls: CardClass, row: 0 | 1 | 2, col: 0 | 1 | 2, name = cls): CritterDef {
  return {
    name, bodyClass: cls, eyes: { class: cls }, ears: { class: cls }, row, col,
    cards: { horn: plain(cls, "horn"), mouth: plain(cls, "mouth"), back: plain(cls, "back"), tail: plain(cls, "tail") },
  };
}
const team = (name: string, ...c: CritterDef[]): TeamDef => ({ name, critters: c as TeamDef["critters"] });

/** Battle with empty hands and no crits; `give` puts exact cards in hand. */
function setup(a: CritterDef[], d: CritterDef[]) {
  const b = createBattle([team("A", ...a), team("D", ...d)], cards, 1);
  startRound(b);
  for (const t of b.teams) { t.hand = []; t.energy = 10; }
  b.rng = () => 0.99;
  const give = (cid: string, cardName: string) => {
    const inst = { uid: b.nextUid++, cardId: byName(cardName).id, owner: cid };
    b.teams[critter(b, cid).team].hand.push(inst);
    return inst.uid;
  };
  return { b, give };
}
const hits = (b: Battle) => b.log.filter((e) => e.t === "hit") as Extract<Battle["log"][number], { t: "hit" }>[];

describe("stats", () => {
  it("pure critter = class base + all six part bonuses", () => {
    const s = critterStats(pure("aquatic", 0, 0), Array(4).fill("aquatic"));
    expect(s).toEqual({ hp: 45, speed: 57, skill: 35, morale: 27 });
    expect(maxHpOf(s)).toBe(420);
  });
});

describe("round flow", () => {
  it("gives 3 energy and 6 cards at start, then +2 energy and 3 cards", () => {
    const b = createBattle([randomTeam("A", cards, createRng(1)), randomTeam("B", cards, createRng(2))], cards, 5);
    startRound(b);
    expect(b.teams[0].energy).toBe(3);
    expect(b.teams[0].hand).toHaveLength(6);
    resolveRound(b, [{}, {}]);
    startRound(b);
    expect(b.teams[0].energy).toBe(5);
    expect(b.teams[0].hand).toHaveLength(9);
  });

  it("is deterministic for the same seed", () => {
    const play = () => {
      const rng = createRng(99);
      const b = createBattle([randomTeam("A", cards, rng), randomTeam("B", cards, rng)], cards, 42);
      while (b.winner === undefined) { startRound(b); resolveRound(b, [randomPlan(b, 0, rng), randomPlan(b, 1, rng)]); }
      return JSON.stringify(b.log);
    };
    expect(play()).toBe(play());
  });

  it("always finishes (fuzz 300 random battles)", () => {
    for (let s = 1; s <= 300; s++) {
      const rng = createRng(s);
      const b = createBattle([randomTeam("A", cards, rng), randomTeam("B", cards, rng)], cards, s);
      while (b.winner === undefined) { startRound(b); resolveRound(b, [randomPlan(b, 0, rng), randomPlan(b, 1, rng)]); }
      expect(b.round).toBeLessThanOrEqual(RULES.maxRounds);
    }
  });

  it("rejects cards of another critter and over-spending", () => {
    const { b, give } = setup([pure("beast", 0, 0), pure("beast", 1, 0), pure("beast", 2, 0)], [pure("plant", 1, 0), pure("plant", 0, 1), pure("plant", 2, 1)]);
    const uid = give("0-0", "Tusk Jab");
    expect(() => resolveRound(b, [{ "0-1": [uid] }, {}])).toThrow(/belongs to/);
    b.teams[0].energy = 0;
    expect(() => resolveRound(b, [{ "0-0": [uid] }, {}])).toThrow(/energy/);
  });
});

describe("damage", () => {
  const A = [pure("beast", 1, 0), pure("beast", 0, 1), pure("beast", 2, 1)];
  const D = [pure("plant", 1, 0), pure("plant", 0, 1), pure("plant", 2, 1)];

  it("applies same-class bonus and class advantage", () => {
    const { b, give } = setup(A, D);
    const card = byName("Tusk Jab"); // beast, no damage effect
    resolveRound(b, [{ "0-0": [give("0-0", "Tusk Jab")] }, {}]);
    expect(hits(b)[0]!.damage).toBe(Math.round(card.attack * 1.1 * 1.15));
  });

  it("targets the closest enemy (front column, same lane)", () => {
    const { b, give } = setup(A, D);
    resolveRound(b, [{ "0-1": [give("0-1", "Tusk Jab")] }, {}]);
    expect(hits(b)[0]!.target).toBe("1-0");
  });

  it("shield absorbs before HP", () => {
    const { b, give } = setup(A, D);
    resolveRound(b, [{ "0-0": [give("0-0", "Tusk Jab")] }, { "1-0": [give("1-0", "Raindrop Ward")] }]);
    const h = hits(b).find((x) => x.target === "1-0")!;
    expect(h.shieldDamage).toBeGreaterThan(0);
  });

  it("Lullaby ignores shield and applies Sleep", () => {
    const { b, give } = setup([pure("bird", 1, 0), pure("bird", 0, 1), pure("bird", 2, 1)], D);
    resolveRound(b, [{ "0-0": [give("0-0", "Lullaby")] }, { "1-0": [give("1-0", "Raindrop Ward")] }]);
    const h = hits(b).find((x) => x.card === byName("Lullaby").id)!;
    expect(h.shieldDamage).toBe(0);
    expect(critter(b, "1-0").statuses.sleep?.stacks).toBe(1);
  });

  /** Damage Tusk Jab does to 1-0 (same setup, no knockout). */
  const jab = () => {
    const { b, give } = setup(A, D);
    critter(b, "1-0").hp = 9999; critter(b, "1-0").shield = 0;
    resolveRound(b, [{ "0-0": [give("0-0", "Tusk Jab")] }, {}]);
    return b.log.filter((e) => e.t === "hit").reduce((s, e) => s + (e.t === "hit" ? e.damage : 0), 0);
  };

  it("enters Last Stand when overflow <= HP left x Morale / 100 (Classic)", () => {
    const d = jab();
    const { b, give } = setup(A, D);
    const t = critter(b, "1-0");
    t.hp = Math.ceil(d * 0.85); // overflow 15% of the blow, allowed ~ 85% x morale(>=27)/100 = 23%
    resolveRound(b, [{ "0-0": [give("0-0", "Tusk Jab")] }, {}]);
    expect(b.log.some((e) => e.t === "lastStand" && e.critter === "1-0")).toBe(true);
  });

  it("a blow far past 0 HP skips Last Stand", () => {
    const { b, give } = setup(A, D);
    critter(b, "1-0").hp = 1;
    resolveRound(b, [{ "0-0": [give("0-0", "Tusk Jab")] }, {}]);
    expect(b.log.some((e) => e.t === "lastStand" && e.critter === "1-0")).toBe(false);
    expect(critter(b, "1-0").alive).toBe(false);
  });

  it("Last Stand ticks follow the Morale thresholds", () => {
    expect([27, 31, 32, 51, 52, 61, 62, 70, 71].map(lastStandTicks)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5]);
  });

  it("Chill prevents Last Stand", () => {
    const d = jab();
    const { b, give } = setup(A, D);
    critter(b, "1-0").hp = Math.ceil(d * 0.85); // would enter Last Stand without Chill
    critter(b, "1-0").statuses.chill = { stacks: 1, rounds: 2 };
    resolveRound(b, [{ "0-0": [give("0-0", "Tusk Jab")] }, {}]);
    expect(critter(b, "1-0").alive).toBe(false);
  });
});

describe("effects", () => {
  it("Moonsip gains 1 energy", () => {
    const { b, give } = setup([pure("beast", 1, 0), pure("beast", 0, 1), pure("beast", 2, 1)], [pure("plant", 1, 0), pure("plant", 0, 1), pure("plant", 2, 1)]);
    const plan: Plan = { "0-0": [give("0-0", "Moonsip")] };
    b.teams[0].energy = 5;
    resolveRound(b, [plan, {}]);
    expect(b.teams[0].energy).toBe(5 - byName("Moonsip").cost + 1);
  });

  it("poison ticks after every action", () => {
    const { b, give } = setup([pure("reptile", 1, 0), pure("reptile", 0, 1), pure("reptile", 2, 1)], [pure("plant", 1, 0), pure("plant", 0, 1), pure("plant", 2, 1)]);
    resolveRound(b, [{ "0-0": [give("0-0", "Toxic Spit")] }, {}]);
    expect(critter(b, "1-0").statuses.poison?.stacks).toBe(1);
    expect(b.log.some((e) => e.t === "poison" && e.critter === "1-0")).toBe(true);
  });
});

describe("Classic rule checks", () => {
  it("Blood Moon: 50 at the end of round 10, then +30 each round", () => {
    const dmg = (round: number) => RULES.bloodMoonDamage + RULES.bloodMoonGrowth * (round - RULES.bloodMoonRound);
    expect([10, 11, 12].map(dmg)).toEqual([50, 80, 110]);
  });
});

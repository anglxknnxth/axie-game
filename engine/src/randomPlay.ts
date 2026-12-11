// Random teams and a random (legal) planner, for the terminal sim and fuzz tests. Real AI comes in Phase 4.
import type { Card, CardClass, Part } from "./cards";
import { RULES } from "./rules";
import { isDisabled } from "./battle";
import type { Battle, CritterDef, Plan, TeamDef, TeamId } from "./types";

const REGULAR: CardClass[] = ["aquatic", "beast", "bird", "bug", "plant", "reptile"];
const PARTS: Part[] = ["horn", "mouth", "back", "tail"];
const SPOTS: [CritterDef["row"], CritterDef["col"]][] = [[0, 0], [1, 1], [2, 2]];

const pick = <T>(rng: () => number, list: T[]): T => list[Math.floor(rng() * list.length)]!;

/** Mostly-pure critters: each part has a 70% chance to match the body class. */
export function randomTeam(name: string, cards: Card[], rng: () => number): TeamDef {
  const critters = SPOTS.map(([row, col], i) => {
    const bodyClass = pick(rng, REGULAR);
    const partClass = () => (rng() < 0.7 ? bodyClass : pick(rng, REGULAR));
    const chosen = Object.fromEntries(PARTS.map((p) => {
      const cls = partClass();
      return [p, pick(rng, cards.filter((c) => c.part === p && c.class === cls)).id];
    })) as Record<Part, string>;
    return { name: `${name} ${i + 1}`, bodyClass, eyes: { class: partClass() }, ears: { class: partClass() }, cards: chosen, row, col };
  });
  return { name, critters: critters as TeamDef["critters"] };
}

export function randomPlan(b: Battle, team: TeamId, rng: () => number, skip = 0.25): Plan {
  const t = b.teams[team];
  const plan: Plan = {};
  let energy = t.energy;
  const hand = [...t.hand].sort(() => rng() - 0.5);
  for (const inst of hand) {
    const c = b.critters.find((x) => x.id === inst.owner)!;
    const card = b.cards.get(inst.cardId)!;
    const mine = (plan[c.id] ??= []);
    if (!c.alive || card.cost > energy || mine.length >= RULES.maxCardsPerCritter || isDisabled(b, c, card) || rng() < skip) continue;
    mine.push(inst.uid);
    energy -= card.cost;
  }
  for (const k of Object.keys(plan)) if (!plan[k]!.length) delete plan[k];
  return plan;
}

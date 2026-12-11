// AI opponent: sample legal plans, simulate the round on copies of the battle, keep the best.
// It does not peek: the opponent's hand is guessed from the cards it has not seen yet (hand + deck).
import { resolveRound, startRound } from "./battle";
import { randomPlan } from "./randomPlay";
import { createRng } from "./rng";
import type { Battle, Plan, TeamId } from "./types";

export type Difficulty = "easy" | "normal" | "hard";
const SETTINGS: Record<Difficulty, { candidates: number; worlds: number; lookahead: number }> = {
  easy: { candidates: 0, worlds: 0, lookahead: 0 },
  normal: { candidates: 40, worlds: 2, lookahead: 0 },
  hard: { candidates: 160, worlds: 5, lookahead: 0 }, // lookahead = top plans that also get a 2nd simulated round
};

export function cloneBattle(b: Battle, seed: number): Battle {
  const { rng, cards, log, ...rest } = b;
  void rng; void log;
  return { ...structuredClone(rest), cards, log: [], rng: createRng(seed) };
}

/** How good the board is for `team` (higher is better). */
export function evaluate(b: Battle, team: TeamId): number {
  if (b.winner === team) return 100;
  if (b.winner !== undefined && b.winner !== null) return -100;
  const side = (t: number) => b.critters.filter((c) => c.team === t)
    .reduce((s, c) => s + (!c.alive ? 0 : c.lastStand ? 0.25 : 0.6 + 0.4 * (c.hp / c.maxHp)), 0);
  const me = b.teams[team], foe = b.teams[1 - team as TeamId];
  return side(team) - side(1 - team) + 0.03 * (me.energy - foe.energy) + 0.01 * (me.hand.length - foe.hand.length);
}

/** A copy of the battle where the foe's hand is a random guess from its unseen cards, plus a foe plan for it. */
function guessWorld(b: Battle, foe: TeamId, rng: () => number, seed: number): { world: Battle; reply: Plan } {
  const world = cloneBattle(b, seed);
  const t = world.teams[foe];
  const unseen = [...t.hand, ...t.deck];
  for (let i = unseen.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [unseen[i], unseen[j]] = [unseen[j]!, unseen[i]!]; }
  t.hand = unseen.slice(0, t.hand.length);
  t.deck = unseen.slice(t.hand.length);
  return { world, reply: randomPlan(world, foe, rng) };
}

const both = (team: TeamId, mine: Plan, theirs: Plan): [Plan, Plan] => (team === 0 ? [mine, theirs] : [theirs, mine]);

export function aiPlan(b: Battle, team: TeamId, difficulty: Difficulty = "normal", seed = b.round * 1000 + team): Plan {
  const rng = createRng(seed);
  const { candidates, worlds, lookahead } = SETTINGS[difficulty];
  if (!candidates) return randomPlan(b, team, rng);

  const foe = (1 - team) as TeamId;
  const seen = new Set<string>();
  const plans: Plan[] = [{}];
  for (let i = 0; i < candidates * 3 && plans.length < candidates; i++) {
    const p = randomPlan(b, team, rng, [0, 0.2, 0.45][i % 3]);
    const key = JSON.stringify(Object.entries(p).map(([k, v]) => [k, [...v].sort()]).sort());
    if (!seen.has(key)) { seen.add(key); plans.push(p); }
  }
  const guesses = Array.from({ length: worlds }, (_, i) => guessWorld(b, foe, rng, seed + i * 7919));

  const after = (p: Plan) => guesses.map((g, i) => {
    const sim = cloneBattle(g.world, seed + i * 31);
    resolveRound(sim, both(team, p, g.reply));
    return sim;
  });
  let scored = plans.map((p) => {
    const sims = after(p);
    return { p, sims, score: sims.reduce((s, x) => s + evaluate(x, team), 0) / sims.length };
  }).sort((x, y) => y.score - x.score);

  // Hard: look one more round ahead for the best few plans (our best of 6 random replies vs a random foe plan).
  if (lookahead) {
    scored = scored.slice(0, lookahead).map(({ p, sims, score }) => {
      const next = sims.map((sim, i) => {
        if (sim.winner !== undefined) return evaluate(sim, team);
        startRound(sim);
        const r2 = createRng(seed + i * 131);
        const foePlan = randomPlan(sim, foe, r2);
        let best = -Infinity;
        for (let k = 0; k < 6; k++) {
          const s2 = cloneBattle(sim, seed + k);
          resolveRound(s2, both(team, randomPlan(s2, team, r2, [0, 0.3][k % 2]), foePlan));
          best = Math.max(best, evaluate(s2, team));
        }
        return best;
      });
      return { p, sims, score: 0.5 * score + 0.5 * (next.reduce((s, x) => s + x, 0) / next.length) };
    }).sort((x, y) => y.score - x.score);
  }
  return scored[0]!.p;
}

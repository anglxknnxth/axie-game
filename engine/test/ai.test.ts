import { describe, expect, it } from "vitest";
import data from "../../data/cards.json";
import { aiPlan, cloneBattle } from "../src/ai";
import { checkPlan, createBattle, resolveRound, startRound } from "../src/battle";
import type { Card } from "../src/cards";
import { randomPlan, randomTeam } from "../src/randomPlay";
import { createRng } from "../src/rng";

const cards = data.cards as Card[];

describe("ai", () => {
  it("clones without touching the real battle", () => {
    const rng = createRng(3);
    const b = createBattle([randomTeam("A", cards, rng), randomTeam("B", cards, rng)], cards, 3);
    startRound(b);
    const before = JSON.stringify(b.critters);
    const sim = cloneBattle(b, 1);
    resolveRound(sim, [randomPlan(sim, 0, rng), randomPlan(sim, 1, rng)]);
    expect(JSON.stringify(b.critters)).toBe(before);
  });

  it("only makes legal plans and beats a random player most of the time", () => {
    let wins = 0;
    for (let s = 1; s <= 30; s++) {
      const rng = createRng(s);
      const b = createBattle([randomTeam("AI", cards, rng), randomTeam("R", cards, rng)], cards, s);
      while (b.winner === undefined) {
        startRound(b);
        const p = aiPlan(b, 0, "normal");
        expect(checkPlan(b, 0, p)).toBeNull();
        resolveRound(b, [p, randomPlan(b, 1, rng)]);
      }
      if (b.winner === 0) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(18);
  });
});

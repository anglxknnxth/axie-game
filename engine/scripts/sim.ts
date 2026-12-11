// Terminal battle sim: npm run sim -- [seed] [--quiet] [--many N] [--ai easy|normal|hard] [--blue easy|normal|hard] (Red = AI, Blue = random unless --blue)
import data from "../../data/cards.json";
import { createBattle, critter, resolveRound, startRound } from "../src/battle";
import type { Card } from "../src/cards";
import { randomPlan, randomTeam } from "../src/randomPlay";
import { aiPlan, type Difficulty } from "../src/ai";
import { createRng } from "../src/rng";
import type { Battle, BattleEvent } from "../src/types";

const cards = data.cards as Card[];
const args = process.argv.slice(2);
const many = args.includes("--many") ? Number(args[args.indexOf("--many") + 1]) : 0;
const ai = args.includes("--ai") ? (args[args.indexOf("--ai") + 1] as Difficulty) : undefined;
const blue = args.includes("--blue") ? (args[args.indexOf("--blue") + 1] as Difficulty) : undefined;
const seed = Number(args.find((a) => /^\d+$/.test(a)) ?? Date.now() % 100000);

function run(seed: number): Battle {
  const rng = createRng(seed * 7919 + 1);
  const b = createBattle([randomTeam("Red", cards, rng), randomTeam("Blue", cards, rng)], cards, seed);
  while (b.winner === undefined) {
    startRound(b);
    resolveRound(b, [ai ? aiPlan(b, 0, ai) : randomPlan(b, 0, rng), blue ? aiPlan(b, 1, blue) : randomPlan(b, 1, rng)]);
  }
  return b;
}

if (many) {
  const wins = [0, 0, 0];
  let rounds = 0;
  for (let s = 1; s <= many; s++) {
    const b = run(s);
    wins[b.winner === null ? 2 : b.winner!]!++;
    rounds += b.round;
  }
  console.log(`${many} battles: Red ${wins[0]}, Blue ${wins[1]}, draw ${wins[2]}, avg rounds ${(rounds / many).toFixed(1)}`);
} else {
  const b = run(seed);
  const name = (id: string) => critter(b, id).def.name;
  const card = (id: string) => b.cards.get(id)!.name;
  console.log(`seed ${seed}`);
  for (const c of b.critters) {
    console.log(`${c.def.name.padEnd(7)} ${c.def.bodyClass.padEnd(8)} HP ${c.maxHp} SPD ${c.stats.speed} SKL ${c.stats.skill} MOR ${c.stats.morale} | ${Object.values(c.def.cards).map(card).join(", ")}`);
  }
  const line = (e: BattleEvent): string | null => {
    switch (e.t) {
      case "roundStart": return `\n== Round ${e.round} (energy ${e.energy.join(" / ")})`;
      case "act": return `${name(e.critter)} plays ${card(e.card)}`;
      case "hit": return `  -> ${name(e.target)}: ${e.damage} HP + ${e.shieldDamage} shield${e.crit ? " CRIT" : ""} (hp ${e.hp}, shield ${e.shield})`;
      case "miss": return `  -> misses (${e.reason})`;
      case "shield": return args.includes("--quiet") ? null : `  ${name(e.critter)} shield +${e.amount} = ${e.total}`;
      case "heal": return `  ${name(e.critter)} heals ${e.amount} (hp ${e.hp})`;
      case "status": return args.includes("--quiet") ? null : `  ${name(e.critter)} ${e.removed ? "loses" : "has"} ${e.id}${e.removed ? "" : ` x${e.stacks}`}`;
      case "poison": return `  ${name(e.critter)} poison -${e.amount} (hp ${e.hp})`;
      case "reflect": return `  ${name(e.critter)} reflects ${e.damage} to ${name(e.target)}`;
      case "energy": return `  team ${e.team} energy ${e.delta > 0 ? "+" : ""}${e.delta} (${e.reason})`;
      case "lastStand": return `  ${name(e.critter)} LAST STAND (${e.ticks} ticks)`;
      case "death": return `  ${name(e.critter)} is out!`;
      case "bloodMoon": return `  Blood Moon: everyone -${e.damage}`;
      case "win": return `\nWinner: ${e.team === null ? "draw" : b.teams[e.team].name}`;
      default: return null;
    }
  };
  for (const e of b.log) { const l = line(e); if (l) console.log(l); }
}

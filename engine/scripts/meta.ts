// Meta search: evolves strong 3-Critter teams by AI vs AI battles, then ranks the best ones.
// npm run meta -w engine -- [generations] [population] [gamesPerEval]
// Output: ranked teams as JSON (engine/scripts/metaOut.json) + a short table.
import { writeFileSync } from "node:fs";
import data from "../../data/cards.json";
import stat from "../../data/statParts.json";
import { aiPlan } from "../src/ai";
import { createBattle, resolveRound, startRound } from "../src/battle";
import type { Card, CardClass, Part } from "../src/cards";
import { randomTeam } from "../src/randomPlay";
import { createRng } from "../src/rng";
import type { CritterDef, TeamDef } from "../src/types";

const cards = data.cards as Card[];
const CLASSES: CardClass[] = ["aquatic", "beast", "bird", "bug", "plant", "reptile"];
const PARTS: Part[] = ["horn", "mouth", "back", "tail"];
const GENS = Number(process.argv[2] ?? 8), POP = Number(process.argv[3] ?? 24), GAMES = Number(process.argv[4] ?? 16);
const rng = createRng(20261211);
const pick = <T>(a: readonly T[]) => a[Math.floor(rng() * a.length)]!;
const byPart = Object.fromEntries(PARTS.map((p) => [p, cards.filter((c) => c.part === p)])) as Record<Part, Card[]>;
const eyeOf = (cls: CardClass) => ({ class: cls, name: stat.eyes.find((e) => e.class === cls)!.name });
const earOf = (cls: CardClass) => ({ class: cls, name: stat.ears.find((e) => e.class === cls)!.name });
const SPOTS: [CritterDef["row"], CritterDef["col"]][] = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]];

/** A Critter mostly of one class (as players build them), with a few off-class parts. */
function critter(cls: CardClass, spot: [CritterDef["row"], CritterDef["col"]], i: number): CritterDef {
  const cardsOf = Object.fromEntries(PARTS.map((p) => {
    const own = byPart[p].filter((c) => c.class === cls);
    return [p, (rng() < 0.8 ? pick(own) : pick(byPart[p])).id];
  })) as Record<Part, string>;
  return { name: `C${i}`, bodyClass: cls, eyes: eyeOf(cls), ears: earOf(cls), row: spot[0], col: spot[1], cards: cardsOf };
}
function freshTeam(): TeamDef {
  const spots = [...SPOTS].sort(() => rng() - 0.5).slice(0, 3);
  return { name: "T", critters: [0, 1, 2].map((i) => critter(pick(CLASSES), spots[i]!, i)) as TeamDef["critters"] };
}
const clone = (t: TeamDef): TeamDef => JSON.parse(JSON.stringify(t));

function mutate(t: TeamDef): TeamDef {
  const n = clone(t);
  const c = pick(n.critters);
  const r = rng();
  if (r < 0.55) { // swap one card for another of the same part (same class more often)
    const p = pick(PARTS);
    const own = byPart[p].filter((k) => k.class === c.bodyClass);
    c.cards[p] = (rng() < 0.6 ? pick(own) : pick(byPart[p])).id;
  } else if (r < 0.7) { // eyes / ears class (stats)
    const cls = pick(CLASSES);
    if (rng() < 0.5) c.eyes = eyeOf(cls); else c.ears = earOf(cls);
  } else if (r < 0.85) { // move a Critter to a free spot or swap two
    const taken = new Set(n.critters.map((x) => `${x.row}${x.col}`));
    const free = SPOTS.filter(([row, col]) => !taken.has(`${row}${col}`));
    const s = pick(free);
    c.row = s[0]; c.col = s[1];
  } else { // new body class, keep parts
    c.bodyClass = pick(CLASSES);
  }
  return n;
}
function cross(a: TeamDef, b: TeamDef): TeamDef {
  const n = clone(a);
  const i = Math.floor(rng() * 3), other = clone(b).critters[i]!;
  if (!n.critters.some((x, j) => j !== i && x.row === other.row && x.col === other.col)) n.critters[i] = other;
  return n;
}

/** One AI vs AI battle; returns 1 win, 0.5 draw, 0 loss for `a`. Both sides play both seats over two games. */
function battle(a: TeamDef, d: TeamDef, seed: number): number {
  const b = createBattle([a, d], cards, seed);
  while (b.winner === undefined) { startRound(b); resolveRound(b, [aiPlan(b, 0, "normal"), aiPlan(b, 1, "normal")]); }
  return b.winner === null ? 0.5 : b.winner === 0 ? 1 : 0;
}
let seed = 1;
function score(t: TeamDef, foes: TeamDef[], games: number): number {
  let s = 0;
  for (let i = 0; i < games; i++) {
    const f = foes[i % foes.length]!;
    s += i % 2 ? 1 - battle(f, t, seed++) : battle(t, f, seed++);
  }
  return s / games;
}

const t0 = Date.now();
// gauntlet: random teams (like the game's AI teams) + pure-class teams
const gauntlet: TeamDef[] = [...Array.from({ length: 12 }, (_, i) => randomTeam("R", cards, createRng(900 + i)))];
let pop = Array.from({ length: POP }, freshTeam).map((t) => ({ t, s: 0 }));
for (let g = 0; g < GENS; g++) {
  const elite = pop.slice(0, Math.max(3, Math.floor(POP / 6))).map((x) => x.t);
  for (const x of pop) x.s = score(x.t, g === 0 ? gauntlet : [...gauntlet.slice(0, 6), ...elite], GAMES);
  pop.sort((x, y) => y.s - x.s);
  console.log(`gen ${g + 1}: best ${(pop[0]!.s * 100).toFixed(0)}%  median ${(pop[Math.floor(POP / 2)]!.s * 100).toFixed(0)}%  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  const keep = pop.slice(0, POP / 3);
  const next = keep.map((x) => ({ t: x.t, s: x.s }));
  while (next.length < POP) {
    const a = pick(keep).t;
    next.push({ t: rng() < 0.3 ? mutate(cross(a, pick(keep).t)) : mutate(rng() < 0.4 ? mutate(a) : a), s: 0 });
  }
  pop = next;
}

// final ranking: the best 12 against a fresh gauntlet and each other, more games
const finalists = pop.slice(0, 12).map((x) => x.t);
const fresh = Array.from({ length: 16 }, (_, i) => randomTeam("F", cards, createRng(5000 + i)));
const ranked = finalists.map((t) => ({ t, vsRandom: score(t, fresh, 32), vsTop: score(t, finalists.filter((x) => x !== t), 22) }))
  .sort((x, y) => y.vsRandom + y.vsTop - (x.vsRandom + x.vsTop));
const name = (id: string) => cards.find((c) => c.id === id)!.name;
for (const r of ranked) {
  console.log(`\n${(r.vsRandom * 100).toFixed(0)}% vs random, ${(r.vsTop * 100).toFixed(0)}% vs top`);
  for (const c of r.t.critters) console.log(`  ${c.bodyClass.padEnd(8)} r${c.row}c${c.col}  eyes ${c.eyes.class} ears ${c.ears.class}  ${PARTS.map((p) => name(c.cards[p])).join(", ")}`);
}
writeFileSync(new URL("./metaOut.json", import.meta.url), JSON.stringify(ranked, null, 1));
console.log(`\ndone in ${((Date.now() - t0) / 1000).toFixed(0)}s`);

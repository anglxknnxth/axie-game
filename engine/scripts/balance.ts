// Class balance check: pure-class teams, AI (normal) vs AI (normal), every class pair, both sides.
// npm run balance -- [battlesPerPair]
import data from "../../data/cards.json";
import { aiPlan } from "../src/ai";
import { createBattle, resolveRound, startRound } from "../src/battle";
import type { Card, CardClass, Part } from "../src/cards";
import { createRng } from "../src/rng";
import type { TeamDef } from "../src/types";

const cards = data.cards as Card[];
const CLASSES: CardClass[] = ["aquatic", "beast", "bird", "bug", "plant", "reptile"];
const PARTS: Part[] = ["horn", "mouth", "back", "tail"];
const N = Number(process.argv[2] ?? 6);

function pureTeam(cls: CardClass, rng: () => number): TeamDef {
  const spots = [[0, 0], [1, 1], [2, 2]] as const;
  return {
    name: cls,
    critters: spots.map(([row, col], i) => {
      const pick = (p: Part) => { const list = cards.filter((c) => c.class === cls && c.part === p); return list[Math.floor(rng() * list.length)]!.id; };
      return { name: `${cls}${i}`, bodyClass: cls, eyes: { class: cls }, ears: { class: cls }, row, col, cards: Object.fromEntries(PARTS.map((p) => [p, pick(p)])) as Record<Part, string> };
    }) as TeamDef["critters"],
  };
}

const wins = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<CardClass, number>;
const games = { ...wins };
const vs: Record<string, number> = {};
let rounds = 0, total = 0, draws = 0;
for (const a of CLASSES) for (const d of CLASSES) {
  if (a === d) continue;
  for (let i = 0; i < N; i++) {
    const seed = total + 1, rng = createRng(seed);
    const b = createBattle([pureTeam(a, rng), pureTeam(d, rng)], cards, seed);
    while (b.winner === undefined) { startRound(b); resolveRound(b, [aiPlan(b, 0, "normal"), aiPlan(b, 1, "normal")]); }
    total++; rounds += b.round; games[a]++; games[d]++;
    if (b.winner === null) { draws++; continue; }
    const w = b.winner === 0 ? a : d;
    wins[w]++;
    vs[`${w}>${w === a ? d : a}`] = (vs[`${w}>${w === a ? d : a}`] ?? 0) + 1;
  }
}
console.log(`${total} battles, avg ${(rounds / total).toFixed(1)} rounds, ${draws} draws\n`);
console.log("class     win%");
for (const c of [...CLASSES].sort((x, y) => wins[y] / games[y] - wins[x] / games[x])) console.log(`${c.padEnd(9)} ${((100 * wins[c]) / games[c]).toFixed(0)}%`);
console.log("\nrow beats column (wins out of " + 2 * N + ")");
console.log("         " + CLASSES.map((c) => c.slice(0, 6).padStart(7)).join(""));
for (const r of CLASSES) console.log(r.padEnd(9) + CLASSES.map((c) => (r === c ? "-" : String(vs[`${r}>${c}`] ?? 0)).padStart(7)).join(""));

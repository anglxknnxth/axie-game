// One test per card: set up the card's condition and check its effect happens.
import { afterAll, describe, expect, it } from "vitest";
import data from "../../data/cards.json";
import testNames from "./testNames.json"; // test label -> card id, so renaming cards in data/cards.json never breaks tests
import { createBattle, critter, resolveRound, previewAttack, previewShield, startRound } from "../src/battle";
import type { Card, CardClass, Part } from "../src/cards";
import { RULES, classMultiplier, comboMultiplier, sameClassMultiplier } from "../src/rules";
import type { Battle, BattleEvent, CritterDef, TeamDef } from "../src/types";

const cards = data.cards as Card[];
const card = (n: string) => {
  const c = cards.find((x) => x.id === (testNames as Record<string, string>)[n]);
  if (!c) throw new Error(`no card ${n}`);
  return c;
};
const plain = (cls: CardClass, part: Part) => cards.find((c) => c.class === cls && c.part === part)!.id;
const SPOTS: [0 | 1 | 2, 0 | 1 | 2][] = [[1, 0], [0, 1], [2, 2]]; // slot 0 front-middle, 1 mid-top, 2 back-bottom

function def(cls: CardClass, i: number, cardOverride: Partial<Record<Part, string>> = {}): CritterDef {
  const [row, col] = SPOTS[i]!;
  return {
    name: `${cls}${i}`, bodyClass: cls, eyes: { class: cls }, ears: { class: cls }, row, col,
    cards: { horn: plain(cls, "horn"), mouth: plain(cls, "mouth"), back: plain(cls, "back"), tail: plain(cls, "tail"), ...cardOverride },
  };
}

type Plans = Record<string, string[]>;
function arena(a: CardClass[] | CardClass = "beast", d: CardClass[] | CardClass = "plant", override?: (i: number, team: number) => Partial<Record<Part, string>>) {
  const A = typeof a === "string" ? [a, a, a] : a, D = typeof d === "string" ? [d, d, d] : d;
  const team = (n: string, cls: CardClass[], t: number): TeamDef => ({ name: n, critters: cls.map((c, i) => def(c, i, override?.(i, t))) as TeamDef["critters"] });
  const b = createBattle([team("A", A, 0), team("D", D, 1)], cards, 1);
  startRound(b);
  for (const t of b.teams) { t.hand = []; t.energy = 10; }
  b.rng = () => 0.99; // no crits unless a test wants them
  const start = b.log.length;
  const give = (cid: string, name: string) => {
    const inst = { uid: b.nextUid++, cardId: card(name).id, owner: cid };
    b.teams[critter(b, cid).team].hand.push(inst);
    return inst.uid;
  };
  const run = (p0: Plans = {}, p1: Plans = {}) => {
    const toPlan = (p: Plans) => Object.fromEntries(Object.entries(p).map(([cid, names]) => [cid, names.map((n) => give(cid, n))]));
    resolveRound(b, [toPlan(p0), toPlan(p1)]);
  };
  const events = <T extends BattleEvent["t"]>(t: T) => b.log.slice(start).filter((e) => e.t === t) as Extract<BattleEvent, { t: T }>[];
  const hitsBy = (name: string, from?: string) => events("hit").filter((h) => h.card === card(name).id && (!from || h.critter === from));
  const total = (name: string, from?: string) => { const h = hitsBy(name, from)[0]!; return h.damage + h.shieldDamage; };
  const st = (cid: string, id: string) => (critter(b, cid).statuses as Record<string, { stacks: number }>)[id]?.stacks ?? 0;
  return { b, c: (id: string) => critter(b, id), give, run, events, hitsBy, total, st };
}

/** Raw damage this engine should produce (no crit, no buffs). */
function raw(name: string, atk: CardClass, tgt: CardClass, mult = 1, comboSkill?: number) {
  const c = card(name);
  let d = c.attack * sameClassMultiplier(c.class, atk) * classMultiplier(c.class, tgt);
  if (comboSkill !== undefined) d *= comboMultiplier(comboSkill);
  return Math.round(d * mult);
}
const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);
const ratio = (x: number, y: number, r: number) => expect(x / y).toBeCloseTo(r, 1);

const covered = new Set<string>();
const t = (name: string, fn: () => void) => { covered.add(name); it(name, fn); };

describe("beast cards", () => {
  t("Somersault", () => {
    const a = arena(); a.run({ "0-0": ["Somersault", "Tusk Jab"] });
    expect(a.st("0-0", "speedUp")).toBe(1);
    const n = arena(); n.run({ "0-0": ["Somersault"] });
    expect(n.st("0-0", "speedUp")).toBe(0);
  });
  t("Twig Rush", () => { const a = arena(); a.run({ "0-0": ["Twig Rush"] }); expect(a.hitsBy("Twig Rush")[0]!.crit).toBe(true); });
  t("Doom Brand", () => { const a = arena(); a.c("0-0").hp = 50; a.run({ "0-0": ["Doom Brand"] }); expect(a.st("1-0", "lethal")).toBe(1); });
  t("Burrow Leap", () => { const a = arena(); a.run({ "0-0": ["Burrow Leap"] }); expect(a.hitsBy("Burrow Leap")[0]!.target).not.toBe("1-0"); });
  t("Rabbit Knife", () => { const a = arena(); a.run({ "0-0": ["Rabbit Knife"] }); expect(a.events("draw").some((e) => e.team === 0)).toBe(true); });
  t("Champion's Prize", () => {
    const a = arena("beast", "aquatic"); a.run({ "0-0": ["Champion's Prize"] }); expect(a.events("draw")).toHaveLength(1);
    const n = arena(); n.run({ "0-0": ["Champion's Prize"] }); expect(n.events("draw")).toHaveLength(0);
  });
  t("Tusk Jab", () => { const a = arena(); a.b.rng = () => 0; a.b.teams[0].energy = 5; a.run({ "0-0": ["Tusk Jab"] }); expect(a.b.teams[0].energy).toBe(5); /* -1 cost +1 crit */ });
  t("Pompom Toss", () => { const a = arena(); a.run({ "0-0": ["Pompom Toss"] }); expect(a.hitsBy("Pompom Toss")).toHaveLength(3); });
  t("Moonsip", () => { const a = arena(); a.b.teams[0].energy = 5; a.run({ "0-0": ["Moonsip"] }); expect(a.b.teams[0].energy).toBe(6); });
  t("Cheer Brigade", () => {
    const a = arena(); a.run({ "0-0": ["Cheer Brigade", "Tusk Jab"] });
    const s = (n: string, m = 1) => Math.round(card(n).shield * 1.1 * m);
    expect(a.c("0-0").roundShield).toBe(s("Cheer Brigade", 1.2) + s("Tusk Jab"));
  });
  t("Midnight Pinch", () => {
    const a = arena(); a.b.teams[0].energy = 5; a.b.teams[1].energy = 5;
    a.run({ "0-0": ["Midnight Pinch", "Tusk Jab"] });
    expect([a.b.teams[0].energy, a.b.teams[1].energy]).toEqual([4, 4]);
  });
  t("Rocket Pounce", () => {
    const a = arena("beast", "bird"); Object.assign(a.c("1-1"), { hp: 0, lastStand: 3 });
    a.run({ "0-2": ["Rocket Pounce"] }, { "1-0": ["Egg Grenade"] });
    expect(a.b.order[0]).toBe("0-2");
  });
  for (const n of ["Shell Cracker", "Shell Pelt"]) t(n, () => {
    const other = n === "Shell Cracker" ? "Shell Pelt" : "Shell Cracker";
    const a = arena(); a.run({ "0-0": [n, other] });
    const x = arena(); x.run({ "0-0": [n, "Tusk Jab"] });
    ratio(a.total(n), x.total(n), 1.2);
  });
  t("Shrill Yip", () => { const a = arena(); a.b.teams[1].energy = 5; a.run({ "0-0": ["Shrill Yip"] }); expect(a.b.teams[1].energy).toBe(4); });
  t("Wild Howl", () => {
    const enteredLastStand = (cards4: string[]) => {
      const a = arena("beast", "bird");
      Object.assign(a.c("0-0"), { hp: 1 });
      a.c("0-0").statuses.moraleDown = { stacks: 4, rounds: 2 }; // tiny morale: normally no Last Stand
      a.run({ "0-0": cards4 }, { "1-0": ["Crown Shot"] });
      return a.events("lastStand").some((e) => e.critter === "0-0");
    };
    expect(enteredLastStand(["Wild Howl", "Tusk Jab", "Tusk Jab", "Tusk Jab"])).toBe(true);
    expect(enteredLastStand(["Tusk Jab", "Tusk Jab", "Tusk Jab", "Tusk Jab"])).toBe(false);
  });
  t("Payback Shot", () => {
    const a = arena(); Object.assign(a.c("0-0"), { hp: 0, lastStand: 5 }); a.run({ "0-0": ["Payback Shot"] });
    near(a.total("Payback Shot"), raw("Payback Shot", "beast", "plant", 2));
  });
  t("Pep Up", () => {
    const a = arena(); a.run({ "0-0": ["Pep Up"] });
    for (const id of ["0-0", "0-1", "0-2"]) expect([a.st(id, "speedUp"), a.st(id, "moraleUp")]).toEqual([1, 1]);
  });
  t("Duelist's Strike", () => { const a = arena(); a.run({ "0-0": ["Duelist's Strike", "Tusk Jab", "Tusk Jab"] }); expect(a.hitsBy("Duelist's Strike")[0]!.crit).toBe(true); });
  t("Twin Fang Slash", () => {
    const a = arena(); a.b.rng = () => 0; a.run({ "0-0": ["Twin Fang Slash"] });
    near(a.total("Twin Fang Slash"), raw("Twin Fang Slash", "beast", "plant", 4));
  });
  t("Candy Charge", () => {
    const a = arena(); a.run({ "0-2": ["Candy Charge"] }, { "1-0": ["Bamboo Troop"] });
    expect(a.hitsBy("Bamboo Troop")[0]!.target).toBe("0-2");
  });
  t("Lumberjack Swing", () => {
    const a = arena("beast", "plant"); a.run({ "0-0": ["Lumberjack Swing"] }, { "1-0": ["Bamboo Troop"] });
    expect(a.events("status").some((e) => e.critter === "1-0" && e.id === "stun")).toBe(true);
  });
});

describe("bird cards", () => {
  t("Sky Fleet", () => {
    const a = arena("bird", "plant"); a.run({ "0-0": ["Sky Fleet"], "0-1": ["Sky Fleet"] });
    const x = arena("bird", "plant"); x.run({ "0-0": ["Sky Fleet"] });
    ratio(a.total("Sky Fleet", "0-0"), x.total("Sky Fleet", "0-0"), 1.2);
  });
  t("Everything Volley", () => { const a = arena("bird"); a.run({ "0-0": ["Everything Volley"] }); expect(a.events("selfDamage")[0]!.amount).toBe(Math.round(a.c("0-0").maxHp * 0.3)); });
  t("Puff Pop", () => {
    const a = arena("bird"); a.run({ "0-0": ["Puff Pop"] }); expect(a.st("1-0", "fear")).toBe(1);
    const d = arena("plant", "bird"); d.run({ "0-0": ["Puff Pop"] }, { "1-0": ["Crown Shot"] });
    expect(d.events("status").some((e) => e.critter === "0-0" && e.id === "fear")).toBe(true);
  });
  t("Hush Money", () => {
    const a = arena("bird"); a.c("0-0").statuses.jinx = { stacks: 1, rounds: 3 }; a.run({ "0-0": ["Hush Money"] });
    expect([a.st("0-0", "jinx"), a.st("1-0", "jinx")]).toEqual([0, 1]);
  });
  t("Dawn Crow", () => { const a = arena("bird"); a.run({ "0-0": ["Dawn Crow"] }); for (const id of ["0-0", "0-1", "0-2"]) expect(a.st(id, "attackUp")).toBe(1); });
  for (const n of ["Chill Gust", "Heartsplit", "Bubble Orb"]) t(n, () => {
    const a = arena(card(n).class); a.run({ "0-0": [n] }); expect(a.c("1-0").statuses.chill?.rounds).toBe(3); // 4, minus this round's end
  });
  t("Shadow Dive", () => { const a = arena("bird", ["plant", "plant", "bird"]); a.run({ "0-0": ["Shadow Dive"] }); expect(a.hitsBy("Shadow Dive")[0]!.target).toBe("1-2"); });
  for (const n of ["First Peck", "Side Slap"]) t(n, () => {
    const cls = card(n).class;
    const a = arena(cls); a.run({ "0-0": [n] });
    const x = arena(cls, "bird"); x.c("1-1").statuses.speedUp = { stacks: 5, rounds: 1 }; x.run({ "0-0": [n] }, { "1-1": ["Egg Grenade"] });
    expect(x.b.order[0]).toBe("1-1");
    ratio(a.total(n) / raw(n, cls, "plant"), x.total(n) / raw(n, cls, "bird"), 1.2);
  });
  t("Egg Grenade", () => { const a = arena("bird"); a.run({ "0-0": ["Egg Grenade"] }); expect(a.events("status").some((e) => e.critter === "0-0" && e.id === "aroma")).toBe(true); });
  for (const [n, other] of [["Plume Lunge", "Armored Lunge"], ["Armored Lunge", "Plume Lunge"]] as const) t(n, () => {
    const cls = card(n).class;
    const a = arena(cls); a.run({ "0-0": [n], "0-1": [other] });
    const x = arena(cls); x.run({ "0-0": [n] });
    ratio(a.total(n, "0-0"), x.total(n, "0-0"), 1.2);
  });
  t("Crown Shot", () => { const a = arena("bird"); a.run({ "0-0": ["Crown Shot"] }); expect(a.c("1-0").disabled).toEqual([{ what: "horn", round: 2 }]); });
  for (const n of ["Bad Sign", "Ink Bubble"]) t(n, () => { const a = arena(card(n).class); a.run({ "0-0": [n] }); expect(a.st("1-0", "jinx")).toBe(1); });
  for (const [n, cls] of [["Bug Catcher", "bug"], ["Fishing Heron", "aquatic"]] as const) t(n, () => {
    const a = arena("bird", ["plant", "plant", cls]); a.c("0-0").hp = 10; a.run({ "0-0": [n] });
    expect(a.hitsBy(n)[0]!.target).toBe("1-2");
  });
  for (const n of ["Truce Note", "Drone Buzz"]) t(n, () => { const a = arena(card(n).class); a.run({ "0-0": [n] }); expect(a.st("1-0", "attackDown")).toBe(1); });
  t("Fluff Bash", () => { const a = arena("bird"); Object.assign(a.c("1-0"), { hp: 0, lastStand: 4 }); a.run({ "0-0": ["Fluff Bash"] }); expect(a.hitsBy("Fluff Bash")[0]!.target).not.toBe("1-0"); });
  t("Reckless Quill", () => { const a = arena("bird"); a.run({ "0-0": ["Reckless Quill"] }); expect(a.st("0-0", "attackDown")).toBe(2); });
  t("Clever Shot", () => { const a = arena("bird"); a.run({ "0-0": ["Clever Shot"] }); expect(a.hitsBy("Clever Shot")[0]!.target).not.toBe("1-0"); });
  t("Lullaby", () => {
    const a = arena("bird"); a.run({ "0-0": ["Lullaby"] }, { "1-0": ["Raindrop Ward"] });
    expect(a.hitsBy("Lullaby")[0]!.shieldDamage).toBe(0);
    expect(a.st("1-0", "sleep")).toBe(1);
  });
  t("Scrap Armor", () => {
    const a = arena("bird"); a.c("0-0").statuses.jinx = { stacks: 1, rounds: 3 }; a.c("0-0").statuses.chill = { stacks: 1, rounds: 3 };
    a.run({ "0-0": ["Scrap Armor"] });
    expect(a.c("0-0").roundShield).toBe(Math.round(card("Scrap Armor").shield * 1.1 * 1.4));
  });
  t("Flurry Peck", () => { const a = arena("bird"); a.c("0-0").statuses.jinx = { stacks: 1, rounds: 3 }; a.run({ "0-0": ["Flurry Peck"] }); expect(a.hitsBy("Flurry Peck")).toHaveLength(2); });
});

describe("bug cards", () => {
  t("Itch Attack", () => {
    const a = arena("bug"); a.c("1-0").statuses.jinx = { stacks: 1, rounds: 3 }; a.run({ "0-0": ["Itch Attack"] });
    near(a.total("Itch Attack"), raw("Itch Attack", "bug", "plant", 1.3));
  });
  t("Numb Lure", () => {
    const a = arena("bug", "bird"); a.run({ "0-0": ["Numb Lure"] }, { "1-0": ["Crown Shot"] });
    expect(a.events("status").some((e) => e.critter === "1-0" && e.id === "stun")).toBe(true);
  });
  t("Barb Jab", () => { const a = arena("bug"); a.run({ "0-0": ["Barb Jab"], "0-1": ["Drone Buzz"] }); expect(a.st("1-0", "poison")).toBe(2); });
  for (const n of ["Leech Sip", "Gulp", "Sap Bite"]) t(n, () => {
    const a = arena(card(n).class); a.c("0-0").hp = 100; a.run({ "0-0": [n] });
    const h = a.hitsBy(n)[0]!;
    expect(a.events("heal").find((e) => e.critter === "0-0")!.amount).toBe(h.damage + h.shieldDamage);
  });
  t("Antenna Ping", () => { const a = arena("bug"); a.b.teams[1].energy = 5; a.run({ "0-0": ["Antenna Ping"], "0-1": ["Antenna Ping"] }); expect(a.b.teams[1].energy).toBe(3); });
  t("Squash Swat", () => { const a = arena("bug", "bug"); a.run({ "0-0": ["Squash Swat"] }); near(a.total("Squash Swat"), raw("Squash Swat", "bug", "bug", 1.5)); });
  t("Wing Gust", () => { const a = arena("bug"); a.run({ "0-0": ["Wing Gust"] }); expect(a.st("1-0", "fragile")).toBe(1); });
  for (const n of ["Stink Cloud", "Mud Fling"]) t(n, () => { const a = arena(card(n).class); a.run({ "0-0": [n] }); expect(a.st("1-0", "stench")).toBe(1); });
  for (const n of ["Shell Hop", "Flank Raid"]) t(n, () => { const a = arena(card(n).class); a.run({ "0-0": [n] }); expect(a.hitsBy(n)[0]!.target).toBe("1-2"); });
  t("Leaf Disguise", () => { const a = arena("bug"); a.b.teams[0].energy = 5; a.run({ "0-0": ["Leaf Disguise", "Bamboo Troop"] }); expect(a.b.teams[0].energy).toBe(5 - card("Leaf Disguise").cost - card("Bamboo Troop").cost + 1); });
  t("Pincer Crush", () => {
    const a = arena("bug", "bird"); a.run({ "0-0": ["Pincer Crush"] }, { "1-0": ["Sky Fleet"] });
    const x = arena("bug", "bird"); x.run({ "0-0": ["Pincer Crush"] });
    ratio(a.total("Pincer Crush"), x.total("Pincer Crush"), 1.3);
  });
  t("Grub Burst", () => {
    const a = arena("bug"); Object.assign(a.c("0-0"), { hp: 0, lastStand: 5 }); a.run({ "0-0": ["Grub Burst"] });
    near(a.total("Grub Burst"), raw("Grub Burst", "bug", "plant", 2));
    expect(a.c("0-0").alive).toBe(false);
  });
  t("Grub Ambush", () => { const a = arena("bug", "bird"); a.run({ "0-0": ["Grub Ambush"] }, { "1-0": ["Truce Note"] }); expect(a.events("status").some((e) => e.critter === "1-0" && e.id === "fear")).toBe(true); });
  t("Mite Nip", () => { const a = arena("bug"); a.run({ "0-0": ["Mite Nip", "Drone Buzz"] }); near(a.total("Mite Nip"), raw("Mite Nip", "bug", "plant", 2, a.c("0-0").stats.skill)); });
  t("Numbing Ooze", () => { const a = arena("bug"); a.run({ "0-0": ["Numbing Ooze", "Drone Buzz"] }); expect(a.c("1-0").disabled[0]?.what).toBe("melee"); });
  t("Beetle Hex", () => {
    const a = arena("bug"); a.run({ "0-0": ["Beetle Hex"] }, { "1-0": ["Fresh Bloom"] });
    expect(a.c("1-0").statuses.healBlock?.locked).toBe(true);
  });
  t("Gum Trap", () => {
    const a = arena("bug", "bird"); a.run({ "0-0": ["Gum Trap"] }, { "1-0": ["Crown Shot"] });
    expect(a.events("status").some((e) => e.critter === "1-0" && e.id === "stun")).toBe(true);
  });
  for (const n of ["Rip Claw", "Third Eye Glare"]) t(n, () => {
    const a = arena("bug"); a.give("1-0", "Bamboo Troop"); a.run({ "0-0": [n, "Drone Buzz"] });
    expect(a.events("discard")).toHaveLength(1);
  });
  t("Dread Chomp", () => { const a = arena("bug"); a.run({ "0-0": ["Dread Chomp"], "0-1": ["Drone Buzz"] }); expect(a.st("1-0", "fear")).toBe(2); });
  t("Twin Sting", () => { const a = arena("bug"); a.run({ "0-0": ["Twin Sting", "Drone Buzz"] }); expect(a.hitsBy("Twin Sting")).toHaveLength(2); });
  t("Current Rush", () => { const a = arena("bug"); a.run({ "0-0": ["Current Rush"] }); expect(a.st("1-0", "speedDown")).toBe(1); });
});

describe("plant cards", () => {
  t("Raindrop Ward", () => { const a = arena("aquatic", "plant"); a.run({ "0-0": ["Cranky Snap"] }, { "1-0": ["Raindrop Ward"] }); expect(a.hitsBy("Cranky Snap")[0]!.target).not.toBe("1-0"); });
  t("Water Store", () => { const a = arena("aquatic", "plant"); a.b.teams[1].energy = 5; a.run({ "0-0": ["Cranky Snap"] }, { "1-0": ["Water Store"] }); expect(a.b.teams[1].energy).toBe(5); });
  t("Bamboo Troop", () => {
    const a = arena("plant", "bird"); a.run({ "0-0": ["Bamboo Troop"], "0-1": ["Sap Bite"] });
    const x = arena("plant", "bird"); x.run({ "0-0": ["Bamboo Troop"] });
    ratio(a.total("Bamboo Troop", "0-0"), x.total("Bamboo Troop", "0-0"), 1.2);
  });
  t("Root Mallet", () => { const a = arena("plant", "bird"); a.b.teams[0].energy = 5; a.run({ "0-0": ["Root Mallet"] }, { "1-0": ["Crown Shot"] }); expect(a.b.teams[0].energy).toBe(5); });
  t("Reed Whip", () => { const a = arena("plant", "beast"); a.run({ "0-0": ["Reed Whip"] }, { "1-0": ["Tusk Jab"] }); expect(a.events("draw").some((e) => e.team === 0)).toBe(true); });
  t("Fresh Bloom", () => { const a = arena("plant"); a.c("0-0").statuses.jinx = { stacks: 1, rounds: 3 }; a.run({ "0-0": ["Fresh Bloom"] }); expect(a.st("0-0", "jinx")).toBe(0); });
  for (const [n, amount] of [["Grove Blessing", 120], ["Honey Feast", 270]] as const) t(n, () => {
    const a = arena("plant"); a.c("0-0").hp = 100; a.run({ "0-1": [n] });
    expect(a.c("0-0").hp).toBe(100 + amount);
  });
  t("Spore Puff", () => {
    const a = arena("plant"); a.run({ "0-0": ["Spore Puff"] }); expect(a.st("1-0", "poison")).toBe(1);
    const d = arena("plant", "bird"); d.run({ "0-0": ["Spore Puff"] }, { "1-0": ["Crown Shot"] }); expect(d.st("1-0", "poison")).toBe(2); // struck + hit
  });
  for (const n of ["Soothing Petal", "Mushroom Mend"]) t(n, () => { const a = arena("plant"); a.c("0-0").hp = 100; a.run({ "0-0": [n] }); expect(a.c("0-0").hp).toBe(220); });
  t("Onion Tears", () => { const a = arena("plant", "bird"); a.run({ "0-0": ["Onion Tears"] }, { "1-0": ["Crown Shot"] }); expect(a.c("1-0").disabled[0]?.what).toBe("ranged"); });
  t("Harvest Gourd", () => { const a = arena("plant"); a.run({ "0-0": ["Harvest Gourd"] }); expect(a.events("draw").some((e) => e.team === 0)).toBe(true); });
  t("Thorn Snare", () => {
    const a = arena("plant"); a.run({ "0-0": ["Thorn Snare"] });
    const x = arena("plant"); x.c("0-0").statuses.speedUp = { stacks: 1, rounds: 1 }; x.run({ "0-0": ["Thorn Snare"] }, { "1-1": ["Sap Bite"] });
    expect(x.b.order.at(-1)).toBe("1-1");
    ratio(a.total("Thorn Snare"), x.total("Thorn Snare"), 1.2);
  });
  t("Morning Dew", () => { const a = arena("plant"); a.c("0-0").statuses.jinx = { stacks: 1, rounds: 3 }; a.run({ "0-1": ["Morning Dew"] }); expect(a.st("0-0", "jinx")).toBe(0); });
  t("Seed Shot", () => { const a = arena("plant", ["plant", "bird", "plant"]); a.run({ "0-0": ["Seed Shot"] }); expect(a.hitsBy("Seed Shot")[0]!.target).toBe("1-1"); });
  t("Pepper Pop", () => { const a = arena("plant"); a.run({ "0-0": ["Pepper Pop"] }); expect(a.c("1-0").disabled[0]?.what).toBe("mouth"); });
  t("Radish Rocket", () => { const a = arena("plant", ["plant", "plant", "bird"]); a.run({ "0-0": ["Radish Rocket", "Sap Bite", "Sap Bite"] }); expect(a.hitsBy("Radish Rocket")[0]!.target).toBe("1-2"); });
  t("Leafy Lunch", () => { const a = arena("plant", "plant"); a.c("0-0").hp = 100; a.run({ "0-0": ["Leafy Lunch"] }); expect(a.events("heal").length).toBe(1); });
  t("Greens Snatch", () => { const a = arena("plant"); a.b.teams[1].energy = 5; a.run({ "0-0": ["Greens Snatch", "Sap Bite"] }); expect(a.b.teams[1].energy).toBe(4); });
  t("Splinter Stab", () => {
    const a = arena("plant", "bird"); a.run({ "0-0": ["Splinter Stab"] }, { "1-0": ["Crown Shot"] });
    expect(a.c("0-0").shieldBroke).toBe(true);
    const x = arena("plant", "bird"); x.run({ "0-0": ["Splinter Stab"] });
    ratio(a.total("Splinter Stab"), x.total("Splinter Stab"), 1.2);
  });
});

describe("reptile cards", () => {
  t("Spike Bulwark", () => { const a = arena("reptile", "bird"); a.run({ "0-0": ["Spike Bulwark"] }, { "1-0": ["Truce Note"] }); expect(a.events("reflect")).toHaveLength(1); });
  t("Pebble Sling", () => { const a = arena("reptile", "bird"); a.run({ "0-0": ["Pebble Sling"] }, { "1-0": ["Crown Shot"] }); expect(a.events("reflect")).toHaveLength(1); });
  t("Crunch", () => { const a = arena("reptile"); a.run({ "0-0": ["Crunch", "Toxic Spit", "Toxic Spit"] }); expect(a.events("status").some((e) => e.critter === "1-0" && e.id === "stun")).toBe(true); });
  t("Close Shave", () => {
    const a = arena("reptile", "bird"); a.run({ "0-0": ["Close Shave"] }, { "1-0": ["Crown Shot"] });
    const x = arena("reptile", "bird"); x.run({ "0-0": ["Spike Bulwark"] }, { "1-0": ["Crown Shot"] });
    ratio(a.total("Crown Shot"), x.total("Crown Shot"), 0.85);
  });
  for (const n of ["Pry Loose", "River Strike"]) t(n, () => { const a = arena("reptile"); a.run({ "0-0": [n] }); expect(a.st("1-0", "speedDown")).toBe(1); });
  t("Bone Chop", () => { const a = arena("reptile", "bird"); a.run({ "0-0": ["Bone Chop"] }, { "1-0": ["Crown Shot"] }); expect(a.events("draw").some((e) => e.team === 0)).toBe(true); });
  t("Pot Volley", () => { const a = arena("reptile", "bird"); a.run({ "0-0": ["Pot Volley"] }, { "1-0": ["Crown Shot"] }); expect(a.hitsBy("Crown Shot")[0]!.damage).toBe(0); });
  t("Snap Bite", () => {
    const a = arena("reptile", "bird"); a.b.teams[0].energy = 5; a.run({ "0-0": ["Snap Bite"] });
    expect(a.b.teams[0].energy).toBe(5);
  });
  t("Nerve Venom", () => { const a = arena("reptile"); a.c("1-0").statuses.poison = { stacks: 1, rounds: null }; a.run({ "0-0": ["Nerve Venom"] }); expect(a.st("1-0", "attackDown")).toBe(2); });
  t("Regrow Scales", () => { const a = arena("reptile"); a.run({ "0-0": ["Regrow Scales"] }); expect(a.events("shield").some((e) => e.critter === "0-0" && e.amount === 20)).toBe(true); });
  t("Flake Dart", () => { const a = arena("reptile"); a.c("1-0").statuses.attackUp = { stacks: 1, rounds: null }; a.b.teams[0].energy = 5; a.run({ "0-0": ["Flake Dart"] }); expect(a.b.teams[0].energy).toBe(5); });
  t("Slick Guard", () => {
    const a = arena("reptile");
    a.c("0-1").def.col = 0; a.c("0-1").def.row = 0; // put a teammate next to 0-0
    a.run({ "0-0": ["Slick Guard"] });
    expect(a.c("0-1").shield).toBe(Math.round(a.c("0-0").roundShield * 0.15));
  });
  t("Spine Toss", () => {
    const a = arena("reptile"); a.run({ "0-0": ["Spine Toss", "Toxic Spit", "Toxic Spit"] }, { "1-0": ["Raindrop Ward"], "1-1": ["Raindrop Ward"] });
    expect(a.hitsBy("Spine Toss")[0]!.target).toBe("1-2");
  });
  t("Ambush", () => { const a = arena("reptile", "bird"); a.run({ "0-0": ["Ambush"] }); near(a.total("Ambush"), raw("Ambush", "reptile", "bird", 1.3)); });
  t("Little Swing", () => { const a = arena("reptile"); a.b.round = 5; a.run({ "0-0": ["Little Swing"] }); near(a.total("Little Swing"), raw("Little Swing", "reptile", "plant", 1.5)); });
  t("Toxic Spit", () => { const a = arena("reptile"); a.run({ "0-0": ["Toxic Spit"] }); expect(a.st("1-0", "poison")).toBe(1); });
  t("Vine Shiv", () => {
    const a = arena("reptile"); a.run({ "0-0": ["Vine Shiv", "Sap Bite"] });
    expect(a.c("0-0").roundShield).toBe(Math.round(card("Vine Shiv").shield * 1.1 * 2) + card("Sap Bite").shield);
  });
  t("Grin Bite", () => { const a = arena("reptile", "aquatic"); a.c("0-0").hp = 100; a.run({ "0-0": ["Grin Bite"] }); expect(a.events("heal")).toHaveLength(1); });
});

describe("aquatic cards", () => {
  t("Cranky Snap", () => { const a = arena("aquatic"); a.c("0-0").hp = 100; a.run({ "0-0": ["Cranky Snap"] }); near(a.total("Cranky Snap"), raw("Cranky Snap", "aquatic", "plant", 1.2)); });
  for (const n of ["Reef Garden", "Reef Bloom"]) t(n, () => {
    const coral = { horn: card("Reef Garden").id, back: card("Reef Bloom").id };
    const a = arena("aquatic", "plant", (i, tm) => (i === 0 && tm === 0 ? coral : {})); a.c("0-0").hp = 100;
    a.run({ "0-0": [n] });
    expect(a.events("heal")[0]!.amount).toBe(100);
  });
  t("Clam Cleave", () => { const a = arena("aquatic", "beast"); a.run({ "0-0": ["Clam Cleave"] }); expect(a.st("0-0", "attackUp")).toBe(1); });
  t("Lure Hook", () => { const a = arena("aquatic", "plant"); a.run({ "0-0": ["Lure Hook"] }); expect(a.st("0-0", "attackUp")).toBe(1); });
  t("Red Tide", () => { const a = arena("aquatic"); a.c("0-0").hp = 10; a.c("1-2").hp = 50; a.run({ "0-0": ["Red Tide"] }); expect(a.hitsBy("Red Tide")[0]!.target).toBe("1-2"); });
  t("Abyss Gore", () => {
    const a = arena("aquatic"); a.run({ "0-0": ["Abyss Gore"] });
    const c = card("Abyss Gore"), shield = a.c("0-0").roundShield;
    near(a.total("Abyss Gore"), Math.round((c.attack * 1.1 * classMultiplier("aquatic", "plant") + shield * 0.3)));
  });
  t("Hero Breaker", () => { const a = arena("aquatic"); Object.assign(a.c("1-0"), { hp: 0, lastStand: 6 }); a.run({ "0-0": ["Hero Breaker"] }); expect(a.c("1-0").alive).toBe(false); });
  t("Fin Dart", () => { const a = arena("aquatic"); a.run({ "0-0": ["Fin Dart"] }); expect(a.events("draw").some((e) => e.team === 0)).toBe(true); });
  t("Conch Jab", () => { const a = arena("aquatic"); a.run({ "0-0": ["Conch Jab"] }); near(a.total("Conch Jab"), raw("Conch Jab", "aquatic", "plant", 1.5)); });
  t("Snail Hide", () => { const a = arena("aquatic", "beast"); a.b.rng = () => 0; a.run({ "0-0": ["Snail Hide"] }, { "1-0": ["Twig Rush"] }); expect(a.hitsBy("Twig Rush")[0]!.crit).toBe(false); });
  t("Sunken Wreck", () => { const a = arena("aquatic", "bird"); a.run({ "0-0": ["Sunken Wreck"] }, { "1-0": ["Crown Shot"] }); expect(a.events("status").some((e) => e.critter === "0-0" && e.id === "attackUp")).toBe(true); });
  t("Spine Poke", () => {
    const a = arena("aquatic"); a.run({ "0-0": ["Spine Poke", "Tail Flick", "Tail Flick"] }, { "1-0": ["Sap Bite"], "1-1": ["Sap Bite"] });
    expect(a.hitsBy("Spine Poke")[0]!.target).toBe("1-2");
  });
  t("Star Throw", () => { const a = arena("aquatic"); a.c("1-0").hp = 1; a.run({ "0-0": ["Star Throw"] }); expect(a.c("1-0").alive).toBe(false); });
  t("Slip Away", () => { const a = arena("aquatic", "bird"); a.run({ "0-0": ["Slip Away"] }, { "1-0": ["Crown Shot"] }); expect(a.st("0-0", "speedUp")).toBe(1); });
  t("Tail Flick", () => { const a = arena("aquatic"); a.b.teams[0].energy = 5; a.run({ "0-0": ["Tail Flick", "Cranky Snap"] }); expect(a.b.teams[0].energy).toBe(5 - card("Tail Flick").cost - 1 + 1); });
  t("Salmon Run", () => { const a = arena("aquatic"); a.run({ "0-0": ["Salmon Run", "Cranky Snap"] }); expect(a.st("0-0", "speedUp")).toBe(1); });
});

afterAll(() => {
  const coveredIds = new Set([...covered].map((n) => (testNames as Record<string, string>)[n]));
  const missing = cards.map((c) => c.id).filter((id) => !coveredIds.has(id));
  if (missing.length) throw new Error(`cards without a test: ${missing.join(", ")}`);
});

describe("target lock (one target per critter per round)", () => {
  const myHits = (a: ReturnType<typeof arena>) => a.events("hit").filter((h) => h.critter === "0-0");
  it("cards after a targeting card hit the same target", () => {
    const a = arena("bird", "plant");
    a.run({ "0-0": ["Clever Shot", "Crown Shot"] });
    const [h1, h2] = myHits(a);
    expect(h1!.target).not.toBe("1-0");
    expect(h2!.target).toBe(h1!.target);
  });
  it("a targeting card played later still picks the target for the whole combo", () => {
    const a = arena("bird", "plant");
    a.run({ "0-0": ["Crown Shot", "Clever Shot"] });
    const [h1, h2] = myHits(a);
    expect(h1!.target).not.toBe("1-0");
    expect(h2!.target).toBe(h1!.target);
  });
  it("without targeting cards every card hits the closest enemy", () => {
    const a = arena("bird", "plant");
    a.run({ "0-0": ["Crown Shot", "Truce Note"] });
    expect(myHits(a).map((h) => h.target)).toEqual(["1-0", "1-0"]);
  });
});

describe("Fear and Stun miss the whole card", () => {
  it("Moonsip gives no energy while Feared", () => {
    const a = arena(); a.b.teams[0].energy = 5; a.c("0-0").statuses.fear = { stacks: 1, rounds: null };
    a.run({ "0-0": ["Moonsip"] });
    expect(a.b.teams[0].energy).toBe(5);
    expect(a.events("miss").length).toBe(1);
  });
  it("a Stunned critter's attack card does nothing and uses up the Stun", () => {
    const a = arena("bird"); a.c("0-0").statuses.stun = { stacks: 1, rounds: null };
    a.run({ "0-0": ["Everything Volley"] });
    expect(a.events("hit").length).toBe(0);
    expect(a.events("selfDamage").length).toBe(0);
    expect(a.st("0-0", "stun")).toBe(0);
  });
  it("a hit on a Stunned critter goes through its shield and uses up the Stun", () => {
    const a = arena("bird"); a.c("1-0").statuses.stun = { stacks: 1, rounds: null };
    a.c("1-0").shield = 500;
    a.run({ "0-0": ["Crown Shot"] });
    const h = a.events("hit").find((e) => e.target === "1-0")!;
    expect(h.damage).toBeGreaterThan(0);
    expect(h.shieldDamage ?? 0).toBe(0);
    expect(a.st("1-0", "stun")).toBe(0);
  });
  it("Fresh Bloom still works while Feared", () => {
    const a = arena("plant"); a.c("0-0").statuses.fear = { stacks: 1, rounds: null }; a.c("0-0").statuses.jinx = { stacks: 1, rounds: 3 };
    a.run({ "0-0": ["Fresh Bloom"] });
    expect(a.st("0-0", "jinx")).toBe(0);
    expect(a.events("miss").length).toBe(0);
  });
  it("Fear for 2 turns misses 2 cards", () => {
    const a = arena(); a.c("0-0").statuses.fear = { stacks: 2, rounds: null };
    a.run({ "0-0": ["Moonsip", "Moonsip", "Moonsip"] });
    expect(a.events("miss").length).toBe(2);
  });
  it("Everything Volley loses HP after the attack lands", () => {
    const a = arena("bird"); a.run({ "0-0": ["Everything Volley"] });
    const ev = a.b.log.map((e) => e.t);
    expect(ev.indexOf("hit")).toBeLessThan(ev.indexOf("selfDamage"));
  });
  it("Everything Volley does not knock out its own Critter while in Last Stand", () => {
    const a = arena("bird"); const me = a.c("0-0"); me.hp = 0; me.lastStand = 3;
    a.run({ "0-0": ["Everything Volley"] });
    expect(a.events("hit").length).toBeGreaterThan(0);
    expect(a.events("selfDamage").length).toBe(0);
    expect(me.alive).toBe(true);
    expect(me.lastStand).toBe(1); // its own card -1, round end -1
  });
});

describe("locked target falls", () => {
  it("the critter's remaining attack cards are wasted, no new target", () => {
    const a = arena(); a.c("1-0").hp = 1;
    a.run({ "0-0": ["Rabbit Knife", "Rabbit Knife"] });
    expect(a.c("1-0").alive).toBe(false);
    expect(a.events("hit").filter((h) => h.critter === "0-0")).toHaveLength(1);
    expect(a.events("miss").some((m) => m.critter === "0-0" && m.reason === "noTarget")).toBe(true);
  });
});

describe("shield preview", () => {
  it("matches the shield the critter gets at round start", () => {
    const a = arena("plant");
    const uids = [a.give("0-0", "Vine Shiv"), a.give("0-0", "Fresh Bloom")];
    const preview = previewShield(a.b, "0-0", uids);
    expect(preview).toBeGreaterThan(0);
    resolveRound(a.b, [{ "0-0": uids }, {}]);
    expect(a.events("shield").find((e) => e.critter === "0-0")!.total).toBe(preview);
  });
});

describe("last stand ticks", () => {
  it("every card anyone plays costs 1 tick", () => {
    const a = arena("plant", "beast");
    Object.assign(a.c("1-0"), { hp: 0, lastStand: 5 });
    a.run({ "0-0": ["Soothing Petal"] }); // support: plays, hits nobody
    expect(a.c("1-0").lastStand).toBe(5 - 1 - RULES.lastStandTickOnRoundEnd);
  });
  it("a card that hits the Critter in Last Stand costs 2 ticks in all", () => {
    const a = arena("beast", "plant");
    Object.assign(a.c("1-0"), { hp: 0, lastStand: 5 });
    a.run({ "0-0": ["Tusk Jab"] });
    expect(a.hitsBy("Tusk Jab")[0]!.target).toBe("1-0");
    expect(a.c("1-0").lastStand).toBe(5 - 2 - RULES.lastStandTickOnRoundEnd);
  });
});

describe("used-up statuses", () => {
  it("Lethal on a Critter makes the next hit it takes a crit, then it is gone", () => {
    const a = arena("beast", "plant");
    a.c("1-0").statuses.lethal = { stacks: 1, rounds: null };
    a.run({ "0-0": ["Tusk Jab"] });
    const h = a.hitsBy("Tusk Jab")[0]!;
    expect(h.target).toBe("1-0");
    expect(h.crit).toBe(true);
    expect(a.st("1-0", "lethal")).toBe(0);
  });
  it("Fear for turns added on top of a timed Fear keeps all stacks past round end", () => {
    const a = arena("bird", "plant");
    a.c("1-0").statuses.fear = { stacks: 1, rounds: 1 }; // like Puff Pop's "until next round" Fear
    a.run({ "0-0": ["Puff Pop"] }); // +1 Fear for 1 turn (lasts until used)
    expect(a.hitsBy("Puff Pop")[0]!.target).toBe("1-0");
    expect(a.st("1-0", "fear")).toBe(2);
  });
});

describe("attack preview", () => {
  it("predicts the same target and damage as a real non-crit hit", () => {
    const a = arena("beast", "plant");
    const uid = a.give("0-0", "Tusk Jab");
    const [p] = previewAttack(a.b, "0-0", [uid]);
    a.b.teams[0].hand = [];
    a.run({ "0-0": ["Tusk Jab"] });
    const h = a.hitsBy("Tusk Jab")[0]!;
    expect(p!.target).toBe(h.target);
    expect(p!.reason).toBeUndefined();
    expect(p!.damage).toBe(h.damage + h.shieldDamage);
    expect(p!.edge).toBe(classMultiplier("beast", "plant") > 1 ? 1 : classMultiplier("beast", "plant") < 1 ? -1 : 0);
  });
  it("names Aroma when it pulls the target away from the closest", () => {
    const a = arena("beast", "plant");
    a.c("1-2").statuses.aroma = { stacks: 1, rounds: 1 };
    const [p] = previewAttack(a.b, "0-0", [a.give("0-0", "Tusk Jab")]);
    expect(p!.target).toBe("1-2");
    expect(p!.reason).toBe("aroma");
  });
});

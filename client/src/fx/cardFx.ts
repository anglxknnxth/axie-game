// One animation recipe per card: windup → move (melee) or shot (ranged) → impacts at the target.
// Designed from each card's illustration; every drawing is our own (fx/shapes.ts + Kenney CC0 particles).
import type { Sample } from "../sfx";

export type Windup = "flap" | "crouch" | "rear" | "glow" | "howl" | "aim" | "spin" | "fade" | "leafCover" | "shadow" | "eye" | "hop";
export type Move = "leap" | "charge" | "pounce" | "flip" | "dive" | "dash" | "burrow" | "roll" | "hop" | "sneak" | "spin" | "jab";
export type Path = "arc" | "high" | "line" | "zigzag" | "spiral" | "float" | "ground" | "wave" | "beam";
export type Trail = "spark" | "fire" | "smoke" | "dust" | "leaf" | "water" | "poison" | "dark" | "gold" | "candy" | "spore" | "swirl";
export type Impact =
  | "burst" | "slash" | "xslash" | "arcSlash" | "claw" | "stab" | "whip" | "bite" | "bigBite" | "bites" | "pinch" | "scratchLines"
  | "fire" | "smoke" | "puff" | "dust" | "dirt" | "leaves" | "petals" | "feathers" | "hearts" | "heartSplit" | "stars" | "sparkle"
  | "confetti" | "bolt" | "flash" | "explode" | "pop" | "rings" | "frost" | "wind" | "swirl" | "goo" | "splash" | "tears" | "fish"
  | "notes" | "sunrays" | "moon" | "chunks" | "wood" | "shards" | "spikes" | "spikesOut" | "web" | "hex" | "eyes" | "skull" | "shadow"
  | "stink" | "poison" | "spores" | "quake" | "cardRip" | "drain" | "coinBack" | "coinBreak" | "hookDrop" | "hookPull" | "slipper"
  | "bloom" | "buffRing" | "darkWisp" | "redCloud";

export type Shot = {
  tex: string; // "s:<shape>" or "p:<particle>"
  path?: Path;
  n?: number; // projectiles per hit
  gap?: number; // ms between them
  spin?: number; // degrees over the flight (otherwise faces the flight direction)
  size?: number;
  tint?: number;
  dur?: number;
  trail?: Trail | null;
};

export type Fx = {
  color: number;
  windup?: Windup;
  move?: Move;
  trail?: Trail; // while moving (melee)
  shot?: Shot;
  hit?: Impact[];
  self?: Impact[]; // on the attacker after the hit
  sfx?: Sample;
  shake?: boolean;
  support?: { self: Impact[]; ally?: string }; // support cards: effect on the caster, tossed shape to the ally they heal
};

const S = (tex: string, o: Omit<Shot, "tex"> = {}): Shot => ({ tex: tex.includes(":") ? tex : `s:${tex}`, ...o });

export const FX: Record<string, Fx> = {
  /* ---------- Beast ---------- */
  somersault: { color: 0xff8a3d, windup: "crouch", move: "flip", trail: "fire", hit: ["fire", "smoke", "burst"], sfx: "punchHeavy" },
  twigRush: { color: 0xd9a441, windup: "rear", move: "charge", trail: "leaf", hit: ["leaves", "stab"], sfx: "wood" },
  doomBrand: { color: 0x9b3cc9, windup: "glow", shot: S("kiss", { path: "line", trail: "dark", dur: 380 }), hit: ["eyes", "darkWisp"], sfx: "debuff" },
  burrowLeap: { color: 0x9c6b3a, move: "burrow", hit: ["dirt", "chunks", "burst"], sfx: "rock" },
  rabbitKnife: { color: 0xff8c1a, shot: S("carrot", { path: "line", dur: 240, trail: "dust", size: 1.1 }), hit: ["slash", "burst"], sfx: "slice" },
  championsPrize: { color: 0xffc83d, windup: "glow", move: "charge", trail: "gold", hit: ["stars", "burst"], sfx: "bell" },
  tuskJab: { color: 0xffe066, move: "jab", hit: ["bolt", "stab"], sfx: "zap" },
  pompomToss: { color: 0x8fd94a, shot: S("pompom", { path: "arc", spin: 360 }), hit: ["puff", "sparkle"], sfx: "soft" },
  moonsip: { color: 0xfff2b0, windup: "glow", shot: S("p:glow", { path: "arc", size: 0.45, trail: "spark" }), hit: ["moon", "flash", "coinBack"], sfx: "magic" },
  cheerBrigade: { color: 0xffb347, windup: "hop", move: "charge", trail: "candy", hit: ["confetti", "burst"], sfx: "punch" },
  midnightPinch: { color: 0x5a6fd6, move: "sneak", hit: ["claw", "coinBack"], sfx: "scratch" },
  rocketPounce: { color: 0xffa230, windup: "crouch", move: "pounce", trail: "fire", hit: ["claw", "fire"], sfx: "punchHeavy" },
  shellCracker: { color: 0xb5773a, move: "leap", hit: ["bigBite", "chunks", "bolt"], sfx: "wood" },
  shellPelt: { color: 0xb5773a, shot: S("nut", { path: "arc", spin: 720 }), hit: ["chunks", "burst"], sfx: "wood" },
  shrillYip: { color: 0xf7e7a8, windup: "howl", shot: S("p:arcSlash", { path: "wave" }), hit: ["rings", "coinBreak"], sfx: "bell" },
  wildHowl: { color: 0xff7a1a, windup: "howl", move: "leap", trail: "fire", hit: ["fire", "slash"], sfx: "punchHeavy" },
  paybackShot: { color: 0xffa230, windup: "aim", shot: S("arrow", { path: "line", trail: "fire", dur: 220, size: 1.2 }), hit: ["fire", "burst"], sfx: "slice" },
  pepUp: { color: 0xffd84a, support: { self: ["sparkle", "buffRing", "confetti"] }, sfx: "buff" },
  duelistsStrike: { color: 0xf0f4ff, move: "dash", hit: ["xslash", "bolt"], sfx: "slice" },
  twinFangSlash: { color: 0xfff0a0, move: "leap", hit: ["xslash", "bolt", "flash"], sfx: "slice" },
  candyCharge: { color: 0xff8fc8, move: "charge", trail: "candy", hit: ["confetti", "hearts"], sfx: "soft" },
  lumberjackSwing: { color: 0xc8952f, windup: "rear", move: "leap", hit: ["arcSlash", "wood", "quake"], sfx: "chop" },

  /* ---------- Bird ---------- */
  skyFleet: { color: 0xff5d5d, move: "charge", trail: "gold", hit: ["stars", "burst"], sfx: "punch" },
  everythingVolley: { color: 0xff7a2e, shot: S("p:flare", { path: "arc", n: 4, gap: 70, size: 0.5, trail: "fire" }), hit: ["fire", "smoke"], self: ["fire"], sfx: "punchHeavy" },
  puffPop: { color: 0xff4d4d, shot: S("balloon", { path: "float", dur: 620 }), hit: ["pop", "burst"], sfx: "pop" },
  hushMoney: { color: 0x7a5cc9, shot: S("envelope", { path: "arc", spin: 0 }), hit: ["darkWisp", "puff"], sfx: "book" },
  dawnCrow: { color: 0xffa53b, windup: "howl", shot: S("p:flare", { path: "line", size: 0.7, trail: "fire" }), hit: ["sunrays", "notes"], sfx: "bell" },
  chillGust: { color: 0x7fe3ff, windup: "flap", shot: S("p:arcSlash", { path: "wave" }), hit: ["wind", "frost"], sfx: "cloth" },
  shadowDive: { color: 0x6f7bd6, move: "dive", hit: ["slash", "feathers"], sfx: "punchHeavy" },
  firstPeck: { color: 0x9fe8a0, shot: S("feather", { path: "zigzag", n: 2, gap: 80, dur: 230, trail: "spark" }), hit: ["feathers", "burst"], sfx: "slice" },
  eggGrenade: { color: 0xfff3a0, shot: S("egg", { path: "high", spin: 360 }), hit: ["flash", "explode"], sfx: "punchHeavy", shake: true },
  plumeLunge: { color: 0xd9b3ff, move: "charge", trail: "spark", hit: ["stab", "feathers"], sfx: "slice" },
  crownShot: { color: 0xff8a3d, shot: S("quill", { path: "line", dur: 240, trail: "fire" }), hit: ["fire", "burst"], sfx: "slice" },
  heartsplit: { color: 0xff6f91, windup: "flap", shot: S("heartArrow", { path: "high", dur: 460, trail: "candy" }), hit: ["heartSplit", "hearts"], sfx: "pluck" },
  badSign: { color: 0x5b3c88, windup: "flap", shot: S("feather", { path: "line", n: 3, gap: 60, tint: 0x2b2140, trail: "dark" }), hit: ["eyes", "feathers"], sfx: "debuff" },
  bugCatcher: { color: 0xb58a4a, move: "leap", hit: ["wood", "stab"], sfx: "wood" },
  fishingHeron: { color: 0x5fc8ff, move: "dive", hit: ["splash", "fish"], sfx: "drop" },
  truceNote: { color: 0xfff3d6, move: "leap", hit: ["feathers", "burst"], sfx: "book" },
  fluffBash: { color: 0xffb3d1, move: "charge", hit: ["puff", "burst"], sfx: "soft" },
  recklessQuill: { color: 0x8b5a2b, shot: S("quill", { path: "line", dur: 260, size: 1.6, trail: "dust" }), hit: ["stab", "feathers"], sfx: "slice" },
  cleverShot: { color: 0x7fe0ff, windup: "aim", shot: S("p:beam", { path: "beam" }), hit: ["flash", "burst"], sfx: "zap" },
  lullaby: { color: 0xff8fd0, windup: "glow", shot: S("note", { path: "zigzag", n: 3, gap: 90, trail: "spark" }), hit: ["notes", "sparkle"], sfx: "pluck" },
  scrapArmor: { color: 0xc7c7c7, move: "spin", hit: ["feathers", "burst"], sfx: "clang" },
  flurryPeck: { color: 0xff8a3d, shot: S("quill", { path: "line", dur: 220, trail: "fire" }), hit: ["fire", "feathers"], sfx: "slice" },

  /* ---------- Bug ---------- */
  itchAttack: { color: 0xffe14d, move: "roll", hit: ["scratchLines", "burst"], sfx: "scratch" },
  numbLure: { color: 0xff9a6b, windup: "glow", move: "leap", hit: ["hearts", "bolt"], sfx: "zap" },
  barbJab: { color: 0x7cd94a, shot: S("spike", { path: "line", dur: 220, trail: "poison" }), hit: ["goo", "burst"], sfx: "slice" },
  leechSip: { color: 0xd9304a, move: "leap", hit: ["bite", "drain"], sfx: "softLight" },
  droneBuzz: { color: 0xffd34d, shot: S("bee", { path: "zigzag", n: 3, gap: 60 }), hit: ["rings", "burst"], sfx: "zap" },
  antennaPing: { color: 0xff9ad5, windup: "howl", shot: S("p:arcSlash", { path: "wave" }), hit: ["rings", "sparkle"], sfx: "bell" },
  squashSwat: { color: 0xf08a3c, move: "leap", hit: ["slipper", "quake"], sfx: "punchHeavy" },
  wingGust: { color: 0xbff5e6, windup: "flap", shot: S("p:arcSlash", { path: "wave" }), hit: ["web", "shards"], sfx: "glassLight" },
  stinkCloud: { color: 0xe8c43a, move: "leap", hit: ["stink", "skull"], sfx: "soft" },
  leafDisguise: { color: 0x5fbf3a, windup: "leafCover", move: "sneak", hit: ["leaves", "slash"], sfx: "cloth" },
  pincerCrush: { color: 0xffcf3d, move: "leap", hit: ["pinch", "chunks", "bolt"], sfx: "rock" },
  grubBurst: { color: 0xff8a30, move: "leap", hit: ["explode", "fire"], sfx: "punchHeavy", shake: true },
  grubAmbush: { color: 0x6b5a40, shot: S("fuzz", { path: "ground", trail: "dust", dur: 420 }), hit: ["puff", "leaves"], sfx: "soft" },
  miteNip: { color: 0xff4d4d, move: "leap", hit: ["bites", "bolt"], sfx: "scratch" },
  numbingOoze: { color: 0x4fb3ff, shot: S("blob", { path: "arc", spin: 180 }), hit: ["goo"], sfx: "drop" },
  beetleHex: { color: 0xffd34d, windup: "glow", shot: S("p:magicStar", { path: "line", size: 0.4, spin: 360, trail: "gold" }), hit: ["hex", "sparkle"], sfx: "magic" },
  gumTrap: { color: 0x8de04a, move: "leap", hit: ["goo", "burst"], sfx: "drop" },
  ripClaw: { color: 0xff5040, move: "leap", hit: ["claw", "cardRip"], sfx: "scratch" },
  dreadChomp: { color: 0x3b2a5a, windup: "shadow", move: "leap", hit: ["bigBite", "shadow"], sfx: "punchHeavy" },
  thirdEyeGlare: { color: 0xff4dd2, windup: "eye", shot: S("p:beam", { path: "beam" }), hit: ["bolt", "flash"], sfx: "zap" },
  twinSting: { color: 0x8fd94a, shot: S("stinger", { path: "line", dur: 220, trail: "spark" }), hit: ["burst"], sfx: "slice" },
  currentRush: { color: 0xa060ff, move: "charge", trail: "swirl", hit: ["swirl", "burst"], sfx: "punch" },

  /* ---------- Plant ---------- */
  raindropWard: { color: 0x5fd0ff, move: "leap", hit: ["splash", "leaves"], sfx: "drop" },
  waterStore: { color: 0x5fc8ff, shot: S("drop", { path: "arc", n: 4, gap: 50 }), hit: ["splash"], sfx: "drop" },
  bambooTroop: { color: 0x9be35a, move: "charge", trail: "leaf", hit: ["stab", "leaves"], sfx: "wood" },
  rootMallet: { color: 0xff8a30, windup: "rear", move: "leap", hit: ["dirt", "quake", "burst"], sfx: "wood" },
  reedWhip: { color: 0xe8c96a, move: "leap", hit: ["whip", "leaves"], sfx: "slice" },
  freshBloom: { color: 0x7fe07a, support: { self: ["bloom", "sparkle"] }, sfx: "heal" },
  sapBite: { color: 0x9be35a, move: "leap", hit: ["bigBite", "drain"], sfx: "punchHeavy" },
  groveBlessing: { color: 0x9be3b0, support: { self: ["wind"], ally: "s:leaf" }, sfx: "heal" },
  sporePuff: { color: 0xffd34d, shot: S("p:puff", { path: "arc", size: 0.45, trail: "spore" }), hit: ["spores", "puff"], sfx: "soft" },
  soothingPetal: { color: 0xffa8d8, support: { self: ["petals", "sparkle"] }, sfx: "heal" },
  onionTears: { color: 0xd6f5c0, move: "leap", hit: ["whip", "tears"], sfx: "slice" },
  harvestGourd: { color: 0xff9a30, move: "roll", hit: ["pop", "burst"], sfx: "soft" },
  thornSnare: { color: 0x9be35a, move: "leap", hit: ["spikes", "burst"], sfx: "scratch" },
  morningDew: { color: 0x9be3ff, support: { self: ["sparkle"], ally: "s:drop" }, sfx: "heal" },
  seedShot: { color: 0x7a6040, shot: S("seed", { path: "spiral", n: 3, gap: 70, dur: 260 }), hit: ["dirt", "burst"], sfx: "pop" },
  mushroomMend: { color: 0xffcf9a, support: { self: ["spores", "sparkle"] }, sfx: "heal" },
  pepperPop: { color: 0xff3d2e, move: "leap", hit: ["fire", "flash"], sfx: "punchHeavy" },
  honeyFeast: { color: 0xff6f91, support: { self: ["sparkle"], ally: "s:cake" }, sfx: "heal" },
  radishRocket: { color: 0xffc8e6, shot: S("turnip", { path: "line", dur: 320, trail: "smoke" }), hit: ["explode", "leaves"], sfx: "punchHeavy" },
  leafyLunch: { color: 0x9be35a, move: "leap", hit: ["bigBite", "leaves"], sfx: "punch" },
  greensSnatch: { color: 0x9be35a, move: "leap", hit: ["bite", "coinBack"], sfx: "coins" },
  splinterStab: { color: 0xc8952f, move: "charge", hit: ["stab", "wood"], sfx: "wood" },

  /* ---------- Reptile ---------- */
  spikeBulwark: { color: 0xb48bd6, move: "roll", hit: ["spikesOut", "burst"], sfx: "clang" },
  crunch: { color: 0xffffff, move: "leap", hit: ["bigBite", "bolt"], sfx: "punchHeavy" },
  closeShave: { color: 0xff8a3d, move: "dash", hit: ["slash"], sfx: "slice" },
  pryLoose: { color: 0xc9c9e0, move: "leap", hit: ["hookPull", "dust"], sfx: "metal" },
  boneChop: { color: 0xe8e0d0, move: "leap", hit: ["arcSlash", "chunks"], sfx: "chop" },
  potVolley: { color: 0xc8784a, shot: S("jar", { path: "high", spin: 540 }), hit: ["chunks", "smoke"], sfx: "rock" },
  snapBite: { color: 0xff9a3d, move: "pounce", hit: ["bigBite", "fire"], sfx: "punchHeavy" },
  nerveVenom: { color: 0xb85cff, shot: S("p:glow", { path: "line", n: 3, gap: 50, size: 0.3, trail: "poison" }), hit: ["goo"], sfx: "drop" },
  riverStrike: { color: 0x9a8a7a, shot: S("p:smoke", { path: "ground", size: 0.5, trail: "dust" }), hit: ["spikes", "dust"], sfx: "rock" },
  regrowScales: { color: 0x7fe0ff, windup: "glow", move: "leap", hit: ["sparkle", "burst"], sfx: "clang" },
  mudFling: { color: 0x6b4a2a, shot: S("blob", { path: "high", spin: 360, size: 1.3 }), hit: ["goo", "stink"], sfx: "soft" },
  flakeDart: { color: 0x9be35a, shot: S("flake", { path: "line", n: 2, gap: 60, dur: 220, trail: "spark" }), hit: ["burst"], sfx: "slice" },
  armoredLunge: { color: 0xb48bd6, move: "charge", hit: ["stab", "flash"], sfx: "metal" },
  slickGuard: { color: 0x7fffb0, move: "leap", hit: ["web", "burst"], sfx: "glassLight" },
  flankRaid: { color: 0x7fe3d0, move: "hop", hit: ["bite"], sfx: "punch" },
  spineToss: { color: 0x5a4a8a, shot: S("spineBall", { path: "line", spin: 720, trail: "dust" }), hit: ["shards", "burst"], sfx: "clang" },
  ambush: { color: 0xd9a441, windup: "leafCover", move: "sneak", hit: ["leaves", "slash"], sfx: "slice" },
  pebbleSling: { color: 0x9a9a9a, windup: "rear", shot: S("rock", { path: "high", spin: 360, size: 1.2 }), hit: ["chunks", "dust"], sfx: "rock" },
  littleSwing: { color: 0xc0b090, windup: "rear", move: "leap", hit: ["arcSlash", "chunks", "quake"], sfx: "rock" },
  toxicSpit: { color: 0xa8e04a, shot: S("blob", { path: "arc" }), hit: ["goo"], sfx: "drop" },
  vineShiv: { color: 0x5fbf3a, shot: S("spike", { path: "line", size: 1.6, trail: "leaf" }), hit: ["leaves", "stab"], sfx: "slice" },
  grinBite: { color: 0xffffff, move: "leap", hit: ["bigBite", "fish"], sfx: "punchHeavy" },

  /* ---------- Aquatic ---------- */
  shellHop: { color: 0x5fc8ff, move: "hop", trail: "water", hit: ["splash", "burst"], sfx: "drop" },
  gulp: { color: 0x5fc8ff, move: "leap", hit: ["bigBite", "swirl"], sfx: "drop" },
  crankySnap: { color: 0xff7a3d, move: "leap", hit: ["bite", "fire"], sfx: "punch" },
  reefGarden: { color: 0x7fffd0, shot: S("shard", { path: "arc", n: 3, gap: 50 }), hit: ["sparkle"], sfx: "glassLight" },
  inkBubble: { color: 0x2a2a3a, shot: S("bubble", { path: "arc", n: 2, gap: 90 }), hit: ["goo"], sfx: "pop" },
  clamCleave: { color: 0xff9a3d, move: "charge", trail: "water", hit: ["pinch", "splash"], sfx: "clang" },
  redTide: { color: 0xd92b3a, move: "leap", hit: ["bites", "redCloud"], sfx: "scratch" },
  abyssGore: { color: 0x7fffb0, windup: "glow", move: "charge", hit: ["stab", "web"], sfx: "metal" },
  lureHook: { color: 0xffe680, windup: "glow", move: "leap", hit: ["hookDrop", "bite"], sfx: "metal" },
  sideSlap: { color: 0x5fd0ff, move: "leap", hit: ["splash", "arcSlash"], sfx: "drop" },
  heroBreaker: { color: 0x7fe0a0, shot: S("swordfin", { path: "line", spin: 720, dur: 300, trail: "fire" }), hit: ["slash", "shards"], sfx: "slice" },
  finDart: { color: 0xff8a3d, shot: S("dart", { path: "line", dur: 220, trail: "fire" }), hit: ["fire", "burst"], sfx: "slice" },
  conchJab: { color: 0x5fd0ff, move: "leap", hit: ["splash", "stab"], sfx: "drop" },
  snailHide: { color: 0xff6fb0, windup: "spin", move: "roll", hit: ["bolt", "burst"], sfx: "clang" },
  sunkenWreck: { color: 0xd9a441, move: "leap", hit: ["quake", "chunks"], sfx: "metal" },
  spinePoke: { color: 0xff8a3d, move: "leap", hit: ["spikesOut", "burst"], sfx: "scratch" },
  starThrow: { color: 0xff8fb1, shot: S("p:pentaStar", { path: "arc", spin: 900, size: 0.8 }), hit: ["stars", "burst"], sfx: "slice" },
  slipAway: { color: 0xff7a3d, move: "dash", trail: "water", hit: ["slash", "splash"], sfx: "slice" },
  tailFlick: { color: 0xffb347, move: "flip", hit: ["moon", "arcSlash"], sfx: "slice" },
  salmonRun: { color: 0x5fc8ff, move: "charge", trail: "water", hit: ["splash", "burst"], sfx: "drop" },
  bubbleOrb: { color: 0x9fe8ff, shot: S("bubble", { path: "float", size: 1.8, dur: 560 }), hit: ["pop", "frost"], sfx: "pop" },
  reefBloom: { color: 0x7fffd0, move: "charge", hit: ["sparkle", "burst"], sfx: "glassLight" },
};

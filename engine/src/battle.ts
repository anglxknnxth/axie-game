// Battle engine: pure, deterministic for a given seed + plans. The client only replays `log`.
import { BUFFS, STATUSES, type Action, type Card, type CardClass, type Condition, type Effect, type Part, type StatusId, type TargetRule, type Trigger, type Who } from "./cards";
import { createRng } from "./rng";
import { RULES, bodyFromCards, boardDistance, classMultiplier, comboMultiplier, critterStats, maxHpOf, sameClassMultiplier, lastStandTicks } from "./rules";
import type { Battle, BattleEvent, CardInstance, Critter, Plan, TeamDef, TeamId, TeamState } from "./types";

const PARTS: Part[] = ["horn", "mouth", "back", "tail"];

type Ctx = {
  self: Critter;
  card?: Card;
  inst?: CardInstance;
  target?: Critter;
  attacker?: Critter;
  attackCard?: Card;
  dealt?: number;
  targetShield?: number; // target's shield before this hit (for "hit" conditions)
  flags: { blockOverflow?: boolean };
};

/* ---------------- setup ---------------- */

export function createBattle(teams: [TeamDef, TeamDef], cardList: Card[], seed: number): Battle {
  const cards = new Map(cardList.map((c) => [c.id, c]));
  const b: Battle = {
    seed, rng: createRng(seed), order: [], round: 0, critters: [], cards, nextUid: 1, winner: undefined, log: [],
    teams: [0, 1].map((id) => ({ id: id as TeamId, name: teams[id]!.name, energy: 0, deck: [], hand: [], discard: [] })) as unknown as [TeamState, TeamState],
  };
  teams.forEach((def, t) => def.critters.forEach((given, slot) => {
    const cd = bodyFromCards(given, (id) => mustCard(b, id).class); // body, eyes and ears follow the cards
    const partClasses = PARTS.map((p) => mustCard(b, cd.cards[p]).class);
    const stats = critterStats(cd, partClasses);
    const c: Critter = {
      id: `${t}-${slot}`, team: t as TeamId, slot, def: cd, stats, maxHp: maxHpOf(stats), hp: maxHpOf(stats),
      shield: 0, roundShield: 0, alive: true, lastStand: 0, statuses: {}, disabled: [],
      played: [], shieldBroke: false, noLastStand: false, once: new Set(),
    };
    b.critters.push(c);
    for (const p of PARTS) for (let i = 0; i < 2; i++) b.teams[t]!.deck.push({ uid: b.nextUid++, cardId: cd.cards[p], owner: c.id });
  }));
  for (const t of b.teams) shuffle(b, t.deck);
  return b;
}

function mustCard(b: Battle, id: string): Card {
  const c = b.cards.get(id);
  if (!c) throw new Error(`unknown card ${id}`);
  return c;
}

/* ---------------- round flow ---------------- */

export function startRound(b: Battle) {
  if (b.winner !== undefined) return;
  b.round++;
  for (const t of b.teams) {
    t.energy = b.round === 1 ? RULES.startEnergy : Math.min(RULES.maxEnergy, t.energy + RULES.energyPerRound);
    draw(b, t, b.round === 1 ? RULES.startDraw : RULES.drawPerRound);
  }
  for (const c of b.critters) {
    c.played = []; c.target = undefined; c.shield = 0; c.roundShield = 0; c.shieldBroke = false; c.noLastStand = false; c.once.clear();
  }
  emit(b, { t: "roundStart", round: b.round, energy: [b.teams[0].energy, b.teams[1].energy] });
}

/** null if the plan is legal for this team, else the reason. */
export function checkPlan(b: Battle, team: TeamId, plan: Plan): string | null {
  const t = b.teams[team];
  const used = new Set<number>();
  let cost = 0;
  for (const [cid, uids] of Object.entries(plan)) {
    const c = b.critters.find((x) => x.id === cid);
    if (!c || c.team !== team) return `not your critter ${cid}`;
    if (!c.alive) return `${cid} is out`;
    if (uids.length > RULES.maxCardsPerCritter) return `${cid}: too many cards`;
    for (const uid of uids) {
      const inst = t.hand.find((h) => h.uid === uid);
      if (!inst || used.has(uid)) return `card ${uid} not in hand`;
      if (inst.owner !== cid) return `card ${uid} belongs to ${inst.owner}`;
      const card = mustCard(b, inst.cardId);
      if (isDisabled(b, c, card)) return `${card.name} is disabled this round`;
      used.add(uid);
      cost += card.cost;
    }
  }
  return cost > t.energy ? "not enough energy" : null;
}

export function isDisabled(b: Battle, c: Critter, card: Card): boolean {
  return c.disabled.some((d) => d.round === b.round && (d.what === card.part || d.what === card.range));
}

export function resolveRound(b: Battle, plans: [Plan, Plan]) {
  if (b.winner !== undefined) return;
  plans.forEach((plan, team) => {
    const err = checkPlan(b, team as TeamId, plan);
    if (err) throw new Error(`team ${team}: ${err}`);
    const t = b.teams[team]!;
    for (const [cid, uids] of Object.entries(plan)) {
      const c = critter(b, cid);
      for (const uid of uids) {
        const i = t.hand.findIndex((h) => h.uid === uid);
        const [inst] = t.hand.splice(i, 1);
        c.played.push(inst!);
        t.discard.push(inst!);
        t.energy -= mustCard(b, inst!.cardId).cost;
      }
    }
  });

  // 1. shields from all played cards
  for (const c of b.critters) {
    if (!c.alive || !c.played.length) continue;
    const total = cardShield(b, c);
    c.shield = c.roundShield = total;
    if (total) emit(b, { t: "shield", critter: c.id, amount: total, total });
  }

  // 2. acting order
  const acting = sortByTurn(b, b.critters.filter((c) => c.alive && c.played.length));
  b.order = acting.map((c) => c.id);

  // 3. actions
  for (const c of acting) {
    for (const inst of [...c.played]) {
      if (!c.alive || b.winner !== undefined) break;
      act(b, c, inst);
      afterAction(b);
      checkWinner(b);
    }
  }
  if (b.winner === undefined) endRound(b);
}

function act(b: Battle, c: Critter, inst: CardInstance) {
  const card = mustCard(b, inst.cardId);
  emit(b, { t: "act", critter: c.id, card: card.id, uid: inst.uid });
  // Every card anyone plays costs each Critter in Last Stand 1 tick (the one it hits loses 2 in all, see damage()).
  for (const x of b.critters) if (x.alive && x.lastStand) tickLastStand(b, x, RULES.lastStandTickOnPlay);
  if (!c.alive) return;
  // The locked target has fallen: this critter's remaining attack cards are wasted this round (no new target).
  if (card.attack > 0 && card.range !== "support" && c.target && !critter(b, c.target).alive)
    return void emit(b, { t: "miss", critter: c.id, target: c.target, reason: "noTarget" });
  // Fear/Stun: the whole card is missed (no attack, no card effects), unless it says it still works.
  if (!card.alwaysWorks) {
    const why = consume(b, c, "fear") ? "fear" : consume(b, c, "stun") ? "stun" : null;
    if (why) return void emit(b, { t: "miss", critter: c.id, ...(c.target ? { target: c.target } : {}), reason: why });
  }
  runCard(b, c, inst, "play", { self: c, card, inst, flags: {} });
  if (!c.alive || card.attack === 0 || card.range === "support") return;

  const target = lockedTarget(b, c, card);
  if (!target) return;
  const mods = attackActions(b, c, card, inst, target);

  const strikes = Math.max(1, ...mods.map((a) => a.strikes ?? 1));
  for (let i = 0; i < strikes && c.alive && target.alive; i++) strike(b, c, card, inst, target, mods);
}

/**
 * A critter picks one target per round and all its cards hit it (as in Classic).
 * The first targeting effect among its played cards (in play order) whose condition holds decides the pick.
 * A new pick is made only when the locked target has fallen.
 */
function lockedTarget(b: Battle, c: Critter, card: Card): Critter | undefined {
  if (c.target) { const locked = critter(b, c.target); return locked.alive ? locked : undefined; }
  const rule = c.played.flatMap((p) => attackActions(b, c, mustCard(b, p.cardId), p)).find((a) => a.target)?.target;
  const target = chooseTarget(b, c, card, rule);
  c.target = target?.id;
  if (target) emit(b, { t: "target", critter: c.id, target: target.id, reason: targetReason(b, c, target, rule), card: card.id });
  return target;
}

/** Why this target: Aroma, the card's rule, Stench on the closer one, or simply the closest. */
function targetReason(b: Battle, c: Critter, target: Critter, rule?: TargetRule): string {
  const closest = enemies(b, c).sort(closeness(c))[0];
  if (has(target, "aroma")) return "aroma";
  if (rule && target !== closest) return typeof rule === "object" ? rule.class : rule;
  if (closest && target !== closest && has(closest, "stench")) return "stench";
  return "closest";
}

/** Shield a critter gets at round start from its played cards (same-class bonus and "play" shield effects). */
function cardShield(b: Battle, c: Critter): number {
  let total = 0;
  for (const inst of c.played) {
    const card = mustCard(b, inst.cardId);
    let s = card.shield * sameClassMultiplier(card.class, c.def.bodyClass);
    const base = s;
    for (const e of card.effects) {
      if (e.on !== "play" || !conditionsHold(b, e.if, { self: c, card, inst, flags: {} })) continue;
      for (const a of e.do) if (a.shield?.of === "card") s += base * (a.shield.pct ?? 0) * (a.shield.per === "selfDebuff" ? debuffCount(c) : 1);
    }
    total += Math.round(s);
  }
  return total;
}

/** Shield this critter would get if it played these hand cards (for the planning screen). Changes nothing. */
export function previewShield(b: Battle, critterId: string, uids: number[]): number {
  const c = critter(b, critterId);
  const hand = b.teams[c.team].hand;
  const saved = c.played;
  c.played = uids.map((u) => hand.find((h) => h.uid === u)).filter((x): x is CardInstance => !!x);
  try { return cardShield(b, c); } finally { c.played = saved; }
}

export type AttackPreview = {
  cardId: string; uid: number;
  /** Predicted target, or undefined for self-cast cards (support or 0 attack). */
  target?: string;
  /** Why the target is not simply the closest enemy: "aroma", "stench" or the card's target rule. */
  reason?: string;
  /** Damage of one strike without crit (shield not taken off), strikes, class edge (+1 / 0 / -1). */
  damage: number; strikes: number; edge: number; ignoreShield: boolean;
};

/**
 * What this critter's planned cards would do if played now (for the planning screen). Changes nothing.
 * Same target lock and damage math as the real attack, without crit or random rolls.
 * Enemy cards are not known yet, so rules that read them (e.g. "idle") are a guess.
 */
export function previewAttack(b: Battle, critterId: string, uids: number[]): AttackPreview[] {
  const c = critter(b, critterId);
  const hand = b.teams[c.team].hand;
  const saved = c.played, savedTarget = c.target;
  c.played = uids.map((u) => hand.find((h) => h.uid === u)).filter((x): x is CardInstance => !!x);
  c.target = undefined;
  try {
    let locked: Critter | undefined, reason: string | undefined;
    const out: AttackPreview[] = [];
    for (const inst of c.played) {
      const card = mustCard(b, inst.cardId);
      const base = { cardId: card.id, uid: inst.uid, damage: 0, strikes: 0, edge: 0, ignoreShield: false };
      if (card.attack === 0 || card.range === "support") { out.push(base); continue; }
      if (!locked) {
        const rule = c.played.flatMap((p) => attackActions(b, c, mustCard(b, p.cardId), p)).find((a) => a.target)?.target;
        locked = chooseTarget(b, c, card, rule);
        if (!locked) { out.push(base); continue; }
        const closest = enemies(b, c).sort(closeness(c))[0];
        if (has(locked, "aroma")) reason = "aroma";
        else if (rule && locked !== closest) reason = typeof rule === "object" ? rule.class : rule;
        else if (closest && locked !== closest && has(closest, "stench")) reason = "stench";
      }
      const mods = attackActions(b, c, card, inst, locked);
      let dmg = card.attack * sameClassMultiplier(card.class, c.def.bodyClass) * classMultiplier(card.class, locked.def.bodyClass);
      if (c.played.length >= 2) dmg *= comboMultiplier(c.stats.skill);
      for (const a of mods) {
        if (a.damage) dmg *= a.damage;
        if (a.damagePerAlly) dmg *= 1 + a.damagePerAlly.value * teammates(b, c, true).filter((x) => x.def.bodyClass === a.damagePerAlly!.class).length;
        if (a.bonusFromShield) dmg += cardShield(b, c) * a.bonusFromShield;
      }
      for (const v of passives(b, locked, "damageTaken")) dmg *= v as number;
      const m = classMultiplier(card.class, locked.def.bodyClass);
      out.push({ ...base, target: locked.id, reason, damage: Math.round(dmg), strikes: Math.max(1, ...mods.map((a) => a.strikes ?? 1)),
        edge: m > 1 ? 1 : m < 1 ? -1 : 0, ignoreShield: mods.some((a) => a.ignoreShield) });
    }
    return out;
  } finally { c.played = saved; c.target = savedTarget; }
}

/** Actions of this card's "attack" effects whose conditions hold. Without a target, only target rules are read. */
function attackActions(b: Battle, c: Critter, card: Card, inst: CardInstance, target?: Critter): Action[] {
  const out: Action[] = [];
  for (const e of card.effects) {
    if (e.on !== "attack") continue;
    if (!target && !e.do.some((a) => a.target)) continue;
    if (conditionsHold(b, e.if, { self: c, card, inst, target, flags: {} })) out.push(...e.do);
  }
  return out;
}

function strike(b: Battle, c: Critter, card: Card, inst: CardInstance, target: Critter, mods: Action[]) {
  let dmg = card.attack * sameClassMultiplier(card.class, c.def.bodyClass) * classMultiplier(card.class, target.def.bodyClass);
  if (c.played.length >= 2) dmg *= comboMultiplier(c.stats.skill);
  for (const a of mods) {
    if (a.damage) dmg *= a.damage;
    if (a.damagePerAlly) dmg *= 1 + a.damagePerAlly.value * teammates(b, c, true).filter((x) => x.def.bodyClass === a.damagePerAlly!.class).length;
    if (a.bonusFromShield) dmg += c.roundShield * a.bonusFromShield;
  }
  const up = c.statuses.attackUp?.stacks ?? 0, down = c.statuses.attackDown?.stacks ?? 0;
  dmg *= Math.pow(1 + RULES.buffStep, up) * Math.pow(1 - RULES.buffStep, down);
  if (up) removeStatus(b, c, "attackUp");
  if (down) removeStatus(b, c, "attackDown");

  let crit = false;
  if (!passives(b, target, "critImmune").length && !has(c, "jinx")) {
    // Lethal sits on the one being hit (Doom Brand puts it on the target): its next hit taken is a crit
    if (consume(b, target, "lethal") || mods.some((a) => a.guaranteedCrit)) crit = true;
    else crit = b.rng() < moraleOf(c) / RULES.critMoraleDivisor + mods.reduce((s, a) => s + (a.critChance ?? 0), 0);
  }
  if (crit) dmg *= RULES.critMultiplier * mods.reduce((m, a) => m * (a.critDamage ?? 1), 1);
  for (const v of passives(b, target, "damageTaken")) dmg *= v as number;

  const ignoreShield = mods.some((a) => a.ignoreShield);
  const targetShield = target.shield;
  const res = dealDamage(b, c, card, target, Math.round(dmg), ignoreShield, mods.some((a) => a.noLastStand), (hp, shield) =>
    emit(b, { t: "hit", critter: c.id, target: target.id, card: card.id, damage: hp, shieldDamage: shield, crit, hp: Math.max(0, target.hp), shield: target.shield }));

  const dealt = res.hp + res.shield;
  runCard(b, c, inst, "hit", { self: c, card, inst, target, dealt, targetShield, flags: {} });
  if (target.alive) runAll(b, target, "struck", { self: target, attacker: c, attackCard: card, flags: {} });
  for (const r of passives(b, target, "reflect") as { pct: number; range: string }[]) {
    if (r.range !== card.range || !c.alive) continue;
    const back = Math.round(dealt * r.pct);
    dealDamage(b, target, undefined, c, back, false, false, () =>
      emit(b, { t: "reflect", critter: target.id, target: c.id, damage: back, hp: Math.max(0, c.hp) }));
  }
  if (crit) for (const m of teammates(b, c, true)) runAll(b, m, "teamCrit", { self: m, flags: {} });
}

/** Applies damage through shield, Last Stand and knockout. `report` runs before any Last Stand/death event. */
function dealDamage(b: Battle, from: Critter, card: Card | undefined, to: Critter, dmg: number, ignoreShield: boolean, noLastStand: boolean,
  report: (hp: number, shield: number) => void) {
  let hpDmg = dmg, shieldDmg = 0;
  // Stun: the next card hit on a stunned critter goes through its shield and uses up the Stun
  // (one stack ends on whichever comes first: this hit, or the stunned critter's own missed card)
  const stunned = card ? consume(b, to, "stun") : false;
  const skip = ignoreShield || stunned || consume(b, to, "sleep");
  if (!skip && to.shield > 0) {
    const fragile = card ? consume(b, to, "fragile") : false;
    const rate = fragile ? 2 : 1;
    const lost = Math.min(to.shield, dmg * rate);
    to.shield -= lost;
    shieldDmg = lost;
    hpDmg = dmg - lost / rate;
    if (to.shield === 0) {
      to.shieldBroke = true;
      if (card) {
        const ctx: Ctx = { self: to, attacker: from, attackCard: card, flags: {} };
        runAll(b, to, "shieldBreak", ctx);
        if (ctx.flags.blockOverflow) hpDmg = 0;
      }
    }
  }
  hpDmg = Math.round(hpDmg);
  if (to.lastStand) {
    report(0, shieldDmg);
    // the play already took 1 tick; being the one hit makes it lastStandTickOnHit for this card
    if (card) tickLastStand(b, to, Math.max(0, RULES.lastStandTickOnHit - RULES.lastStandTickOnPlay));
    return { hp: 0, shield: shieldDmg };
  }
  const before = to.hp;
  to.hp -= hpDmg;
  report(hpDmg, shieldDmg);
  if (to.hp <= 0) knockout(b, to, before, -to.hp, noLastStand);
  return { hp: hpDmg, shield: shieldDmg };
}

/** HP hit 0. `before` = HP left before the blow, `overflow` = damage past 0. */
function knockout(b: Battle, c: Critter, before: number, overflow: number, noLastStand: boolean) {
  c.hp = 0;
  const sure = passives(b, c, "guaranteedLastStand").length > 0;
  const can = !has(c, "chill") && !noLastStand && (sure || overflow <= (before * moraleOf(c)) / 100);
  if (!can) return die(b, c);
  c.lastStand = lastStandTicks(moraleOf(c));
  emit(b, { t: "lastStand", critter: c.id, ticks: c.lastStand });
}

function tickLastStand(b: Battle, c: Critter, n: number) {
  c.lastStand -= n;
  if (c.lastStand <= 0) die(b, c);
  else emit(b, { t: "lastStand", critter: c.id, ticks: c.lastStand });
}

function die(b: Battle, c: Critter) {
  if (!c.alive) return;
  c.alive = false; c.hp = 0; c.lastStand = 0; c.shield = 0; c.statuses = {};
  const t = b.teams[c.team];
  for (const pile of ["deck", "hand", "discard"] as const) t[pile] = t[pile].filter((x) => x.owner !== c.id);
  emit(b, { t: "death", critter: c.id });
}

function afterAction(b: Battle) {
  for (const c of b.critters) {
    const p = c.statuses.poison;
    if (!c.alive || !p || c.lastStand) continue;
    const dmg = p.stacks * RULES.poisonPerStack;
    const before = c.hp;
    c.hp -= dmg;
    emit(b, { t: "poison", critter: c.id, amount: dmg, hp: Math.max(0, c.hp) });
    if (c.hp <= 0) knockout(b, c, before, -c.hp, false);
  }
  for (const c of b.critters) if (c.alive) runAll(b, c, "turn", { self: c, flags: {} });
}

function endRound(b: Battle) {
  for (const c of b.critters) if (c.alive) runAll(b, c, "roundEnd", { self: c, flags: {} });
  for (const c of b.critters) {
    if (!c.alive) continue;
    for (const id of Object.keys(c.statuses) as StatusId[]) {
      const s = c.statuses[id]!;
      if (s.rounds === null) continue;
      s.rounds--;
      if (s.rounds <= 0) removeStatus(b, c, id);
    }
    c.disabled = c.disabled.filter((d) => d.round > b.round);
    if (c.lastStand) tickLastStand(b, c, RULES.lastStandTickOnRoundEnd);
  }
  if (b.round >= RULES.bloodMoonRound) {
    const dmg = RULES.bloodMoonDamage + RULES.bloodMoonGrowth * (b.round - RULES.bloodMoonRound);
    emit(b, { t: "bloodMoon", damage: dmg });
    for (const c of b.critters) {
      if (!c.alive) continue;
      c.hp -= dmg;
      if (c.hp <= 0 || c.lastStand) die(b, c); // no Last Stand from Blood Moon
    }
  }
  emit(b, { t: "roundEnd", round: b.round });
  checkWinner(b);
  if (b.winner === undefined && b.round >= RULES.maxRounds) { b.winner = null; emit(b, { t: "win", team: null }); }
}

function checkWinner(b: Battle) {
  if (b.winner !== undefined) return;
  const alive = [0, 1].map((t) => b.critters.some((c) => c.team === t && c.alive));
  if (alive[0] && alive[1]) return;
  b.winner = alive[0] ? 0 : alive[1] ? 1 : null;
  emit(b, { t: "win", team: b.winner });
}

/* ---------------- effects ---------------- */

function runCard(b: Battle, c: Critter, inst: CardInstance, on: Trigger, ctx: Ctx) {
  const card = mustCard(b, inst.cardId);
  card.effects.forEach((e, i) => fire(b, c, inst, card, e, i, on, ctx));
}

function runAll(b: Battle, c: Critter, on: Trigger, ctx: Ctx) {
  for (const inst of c.played) runCard(b, c, inst, on, { ...ctx, card: mustCard(b, inst.cardId), inst, flags: ctx.flags });
}

function fire(b: Battle, c: Critter, inst: CardInstance, card: Card, e: Effect, i: number, on: Trigger, ctx: Ctx) {
  if (e.on !== on) return;
  const key = `${inst.uid}:${i}`;
  if (e.once && c.once.has(key)) return;
  if (!conditionsHold(b, e.if, { ...ctx, card, inst })) return;
  if (e.once) c.once.add(key);
  for (const a of e.do) apply(b, { ...ctx, self: c, card, inst, flags: ctx.flags }, a);
}

/** Passive ("round") action values of a key, from cards this critter played this round. */
function passives(b: Battle, c: Critter, key: keyof Action): unknown[] {
  const out: unknown[] = [];
  if (!c.alive) return out;
  for (const inst of c.played) {
    const card = mustCard(b, inst.cardId);
    for (const e of card.effects) {
      if (e.on !== "round" || !conditionsHold(b, e.if, { self: c, card, inst, flags: {} })) continue;
      for (const a of e.do) if (a[key] !== undefined) out.push(a[key]);
    }
  }
  return out;
}

function conditionsHold(b: Battle, conds: Condition[] | undefined, ctx: Ctx): boolean {
  return (conds ?? []).every((cond) => Object.entries(cond).every(([k, v]) => check(b, ctx, k as keyof Condition, v)));
}

function check(b: Battle, ctx: Ctx, k: keyof Condition, v: unknown): boolean {
  const { self, card, target } = ctx;
  const others = () => self.played.filter((p) => p !== ctx.inst).map((p) => mustCard(b, p.cardId));
  const chained = () => teammates(b, self, false).flatMap((m) => m.played.map((p) => mustCard(b, p.cardId)));
  const match = (list: Card[], m: { class?: CardClass; family?: string; count: number }) =>
    list.filter((x) => (!m.class || x.class === m.class) && (!m.family || x.family === m.family)).length >= m.count;
  switch (k) {
    case "combo": return self.played.length >= (v as number);
    case "comboWith": return match(others(), v as never);
    case "chain": return !!card && chained().some((x) => x.class === card.class);
    case "chainWith": return match(chained(), v as never);
    case "selfHpBelow": return self.hp / self.maxHp < (v as number);
    case "selfLastStand": return (self.lastStand > 0) === v;
    case "anyLastStand": return b.critters.some((c) => c.lastStand > 0) === v;
    case "selfDebuffed": return (debuffCount(self) > 0) === v;
    case "shieldBroken": return self.shieldBroke === v;
    case "shieldIntact": return (self.roundShield > 0 && !self.shieldBroke) === v;
    case "hasTeammates": return (teammates(b, self, false).length > 0) === v;
    case "frontAlly": return (frontline(b, self, false) !== undefined) === v;
    case "enemiesAtLeast": return enemies(b, self).length >= (v as number);
    case "actsFirst": return (b.order[0] === self.id) === v;
    case "actsLast": return (b.order[b.order.length - 1] === self.id) === v;
    case "roundAfter": return b.round > (v as number);
    case "targetClass": return !!target && (v as CardClass[]).includes(target.def.bodyClass);
    case "attackerClass": return !!ctx.attackCard && (v as CardClass[]).includes(ctx.attackCard.class);
    case "target": {
      if (!target) return false;
      switch (v) {
        case "debuffed": return debuffCount(target) > 0;
        case "buffed": return BUFFS.some((s) => has(target, s));
        case "shielded": return (ctx.targetShield ?? target.shield) > 0;
        case "poisoned": return has(target, "poison");
        case "lastStand": return target.lastStand > 0;
        case "idle": return target.played.length === 0;
        case "faster": return speedOf(target) > speedOf(self);
      }
    }
  }
  return false;
}

function apply(b: Battle, ctx: Ctx, a: Action) {
  const { self } = ctx;
  const team = b.teams[self.team], enemy = b.teams[1 - self.team as TeamId];
  if (a.status) for (const c of who(b, ctx, a.status.to)) {
    const n = a.status.turns ?? a.status.stacks ?? 1;
    addStatus(b, c, a.status.id, n, a.status.rounds ?? null, a.status.locked);
  }
  if (a.gainEnergy) changeEnergy(b, team, a.gainEnergy, "gain");
  if (a.stealEnergy && enemy.energy > 0) { changeEnergy(b, enemy, -1, "stolen"); changeEnergy(b, team, 1, "steal"); }
  if (a.destroyEnergy && enemy.energy > 0) changeEnergy(b, enemy, -a.destroyEnergy, "destroyed");
  if (a.draw) draw(b, team, a.draw);
  if (a.discardEnemy) for (let i = 0; i < a.discardEnemy && enemy.hand.length; i++) {
    const [x] = enemy.hand.splice(Math.floor(b.rng() * enemy.hand.length), 1);
    enemy.discard.push(x!);
    emit(b, { t: "discard", team: enemy.id, uid: x!.uid });
  }
  if (a.heal) {
    const per = a.heal.perPart ? partsWithFamily(b, self, a.heal.perPart) : 1;
    for (const c of who(b, ctx, a.heal.to)) heal(b, c, a.heal.amount * per);
  }
  if (a.lifesteal && ctx.dealt) heal(b, self, Math.round(ctx.dealt * a.lifesteal));
  if (a.selfDamage && !self.lastStand) { // in Last Stand there is no HP left to lose (only ticks end it)
    const d = Math.round(self.maxHp * a.selfDamage.maxHpPct);
    const before = self.hp;
    self.hp -= d;
    emit(b, { t: "selfDamage", critter: self.id, amount: d, hp: Math.max(0, self.hp) });
    if (self.hp <= 0) knockout(b, self, before, -self.hp, false);
  }
  if (a.shield && a.shield.of !== "card") {
    const amount = Math.round(a.shield.flat ?? (a.shield.of === "damage" ? (ctx.dealt ?? 0) : self.shield) * (a.shield.pct ?? 0));
    for (const c of a.shield.to === "adjacent" ? adjacent(b, self) : [self]) {
      if (!amount) break;
      c.shield += amount;
      emit(b, { t: "shield", critter: c.id, amount, total: c.shield });
    }
  }
  if (a.cleanse) for (const c of who(b, ctx, a.cleanse)) {
    for (const id of debuffs(c)) if (!c.statuses[id]!.locked) removeStatus(b, c, id);
    emit(b, { t: "cleanse", critter: c.id });
  }
  if (a.transferDebuffs && ctx.target) for (const id of debuffs(self)) {
    const s = self.statuses[id]!;
    if (s.locked) continue;
    addStatus(b, ctx.target, id, s.stacks, s.rounds);
    removeStatus(b, self, id);
  }
  if (a.disable) for (const c of who(b, ctx, a.disable.to)) {
    c.disabled.push({ what: a.disable.what, round: b.round + a.disable.rounds });
    emit(b, { t: "disable", critter: c.id, what: a.disable.what, round: b.round + a.disable.rounds });
  }
  if (a.endLastStand) for (const c of who(b, ctx, a.endLastStand)) if (c.lastStand) die(b, c);
  if (a.blockOverflow) ctx.flags.blockOverflow = true;
}

function who(b: Battle, ctx: Ctx, w: Who): Critter[] {
  const list = (() => {
    switch (w) {
      case "self": return [ctx.self];
      case "target": return ctx.target ? [ctx.target] : [];
      case "attacker": return ctx.attacker ? [ctx.attacker] : [];
      case "team": return teammates(b, ctx.self, true);
      case "adjacent": return adjacent(b, ctx.self);
      case "frontline": return [frontline(b, ctx.self, true)!];
    }
  })();
  return list.filter((c) => c?.alive);
}

/* ---------------- statuses ---------------- */

const DEBUFFS = STATUSES.filter((s) => !BUFFS.includes(s));
const has = (c: Critter, s: StatusId) => (c.statuses[s]?.stacks ?? 0) > 0;
const debuffs = (c: Critter) => DEBUFFS.filter((s) => has(c, s));
const debuffCount = (c: Critter) => debuffs(c).length;

function addStatus(b: Battle, c: Critter, id: StatusId, stacks: number, rounds: number | null, locked?: boolean) {
  if (!c.alive) return;
  const s = c.statuses[id];
  // stacks share one timer: a status that lasts until used (rounds null) stays that way, so its stacks are never cut short
  if (s) { s.stacks += stacks; s.rounds = s.rounds === null || rounds === null ? null : Math.max(s.rounds, rounds); s.locked ||= locked; }
  else c.statuses[id] = { stacks, rounds, ...(locked ? { locked } : {}) };
  emit(b, { t: "status", critter: c.id, id, stacks: c.statuses[id]!.stacks });
}

function removeStatus(b: Battle, c: Critter, id: StatusId) {
  if (!c.statuses[id]) return;
  delete c.statuses[id];
  emit(b, { t: "status", critter: c.id, id, stacks: 0, removed: true });
}

/** Uses one stack of a "next time" status (and tells the client, so its icon count drops right away). */
function consume(b: Battle, c: Critter, id: StatusId): boolean {
  const s = c.statuses[id];
  if (!s || s.stacks <= 0) return false;
  const left = --s.stacks;
  if (left <= 0) delete c.statuses[id];
  emit(b, { t: "status", critter: c.id, id, stacks: Math.max(0, left), used: true, ...(left <= 0 ? { removed: true } : {}) });
  return true;
}

const pct = (c: Critter, up: StatusId, down: StatusId) =>
  1 + RULES.buffStep * ((c.statuses[up]?.stacks ?? 0) - (c.statuses[down]?.stacks ?? 0));
/** Acting order: "acts first" cards, then Speed, then lower HP, Skill, Morale. Also used by the client to preview the order. */
export function sortByTurn(b: Battle, list: Critter[]): Critter[] {
  const first = (c: Critter) => passives(b, c, "actFirst").length > 0;
  return [...list].sort((x, y) =>
    Number(first(y)) - Number(first(x)) || speedOf(y) - speedOf(x) || x.hp - y.hp ||
    y.stats.skill - x.stats.skill || y.stats.morale - x.stats.morale || x.id.localeCompare(y.id));
}

export const speedOf = (c: Critter) => c.stats.speed * pct(c, "speedUp", "speedDown");
export const moraleOf = (c: Critter) => c.stats.morale * pct(c, "moraleUp", "moraleDown");

function heal(b: Battle, c: Critter, amount: number) {
  if (!c.alive || c.lastStand || has(c, "healBlock") || amount <= 0) return;
  const before = c.hp;
  c.hp = Math.min(c.maxHp, c.hp + amount);
  if (c.hp > before) emit(b, { t: "heal", critter: c.id, amount: c.hp - before, hp: c.hp });
}

function changeEnergy(b: Battle, t: TeamState, delta: number, reason: string) {
  const before = t.energy;
  t.energy = Math.max(0, Math.min(RULES.maxEnergy, t.energy + delta));
  if (t.energy !== before) emit(b, { t: "energy", team: t.id, delta: t.energy - before, energy: t.energy, reason });
}

function draw(b: Battle, t: TeamState, n: number) {
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (!t.deck.length) { t.deck = t.discard; t.discard = []; shuffle(b, t.deck); }
    const x = t.deck.pop();
    if (!x) break;
    t.hand.push(x);
    drawn++;
  }
  if (drawn) emit(b, { t: "draw", team: t.id, count: drawn });
}

function partsWithFamily(b: Battle, c: Critter, family: string): number {
  const parts = PARTS.filter((p) => mustCard(b, c.def.cards[p]).family === family).length;
  return parts + [c.def.eyes, c.def.ears].filter((p) => p.family === family).length;
}

/* ---------------- positions & targeting ---------------- */

export const critter = (b: Battle, id: string) => b.critters.find((c) => c.id === id)!;
const enemies = (b: Battle, c: Critter) => b.critters.filter((x) => x.alive && x.team !== c.team);
const teammates = (b: Battle, c: Critter, includeSelf: boolean) =>
  b.critters.filter((x) => x.alive && x.team === c.team && (includeSelf || x !== c));
const adjacent = (b: Battle, c: Critter) =>
  teammates(b, c, false).filter((x) => Math.abs(x.def.row - c.def.row) + Math.abs(x.def.col - c.def.col) === 1);

/** Frontmost teammate; same row as `c` wins ties, then the upper row. */
function frontline(b: Battle, c: Critter, includeSelf: boolean): Critter | undefined {
  return teammates(b, c, includeSelf)
    .sort((x, y) => x.def.col - y.def.col || Math.abs(x.def.row - c.def.row) - Math.abs(y.def.row - c.def.row) || x.def.row - y.def.row)[0];
}

/** Closest = the shortest real distance on the board from the attacker (rules.ts boardDistance); ties go to the upper lane. */
const closeness = (from: Critter) => (x: Critter, y: Critter) =>
  boardDistance(from.def, x.def) - boardDistance(from.def, y.def) || x.def.row - y.def.row || x.def.col - y.def.col;

export function chooseTarget(b: Battle, from: Critter, card: Card, rule?: TargetRule): Critter | undefined {
  let pool = enemies(b, from).filter((e) => {
    const blocked = (passives(b, e, "untargetableBy") as CardClass[][]).some((cls) => cls.includes(from.def.bodyClass));
    return !(blocked && teammates(b, e, false).length > 0);
  });
  if (!pool.length) return undefined;
  const narrow = (f: (c: Critter) => boolean) => { const p = pool.filter(f); if (p.length) pool = p; };
  narrow((e) => !has(e, "stench"));
  const aroma = pool.filter((e) => has(e, "aroma"));
  const byClose = closeness(from);
  if (aroma.length) return aroma.sort(byClose)[0];

  if (typeof rule === "object") narrow((e) => e.def.bodyClass === rule.class);
  switch (rule) {
    case "fastest": return pool.sort((x, y) => speedOf(y) - speedOf(x) || byClose(x, y))[0];
    case "furthest": return pool.sort((x, y) => byClose(y, x))[0];
    case "skipClosest": if (pool.length >= 2) return pool.sort(byClose)[1]; break;
    case "skipLastStand": narrow((e) => !e.lastStand); break;
    case "injured": return pool.sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp || byClose(x, y))[0];
    case "lowestShield": return pool.sort((x, y) => x.shield - y.shield || byClose(x, y))[0];
    case "idle": narrow((e) => e.played.length === 0); break;
  }
  void card;
  return pool.sort(byClose)[0];
}

/* ---------------- misc ---------------- */

function shuffle<T>(b: Battle, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(b.rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
}

function emit(b: Battle, e: BattleEvent) { b.log.push(e); }

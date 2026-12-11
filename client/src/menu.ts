// Menu pages (plain DOM): top nav, Team builder and Card Explorer.
import { bodyFromCards, createRng, critterStats, maxHpOf, randomTeam, type Card, type CardClass, type CritterDef, type Difficulty, type Part, type TeamDef } from "@game/engine";
import data from "../../data/cards.json";
import statParts from "../../data/statParts.json";
import { cardImg } from "./cardArt";
import { classIconCanvas, critterCanvas, type Look } from "./critterArt";
import { lookFromCards } from "./critterLook";
import { CLASS_COLOR, CLASS_LABEL, hex } from "./theme";
import { META_LINEUPS } from "./metaLineups";
import { loadRating, tierOf } from "./rating";

const cards = data.cards as Card[];
const byId = new Map(cards.map((c) => [c.id, c]));
const CLASSES: CardClass[] = ["aquatic", "beast", "bird", "bug", "plant", "reptile"];
/** Secret classes come from 2 cards of each parent class; shown as e.g. "Dusk (Reptile + Aquatic)". */
const SECRET_LABEL: Partial<Record<CardClass, string>> = { dusk: "Dusk (Reptile + Aquatic)", dawn: "Dawn (Plant + Bird)", mech: "Mech (Beast + Bug)" };
const PARTS: Part[] = ["horn", "mouth", "back", "tail"];
const PART_LABEL: Record<Part, string> = { horn: "Horn", mouth: "Mouth", back: "Back", tail: "Tail" };
const SPOTS = [
  { label: "Front · top", row: 0, col: 0 }, { label: "Front · middle", row: 1, col: 0 }, { label: "Front · bottom", row: 2, col: 0 },
  { label: "Middle · top", row: 0, col: 1 }, { label: "Middle · middle", row: 1, col: 1 }, { label: "Middle · bottom", row: 2, col: 1 },
  { label: "Back · top", row: 0, col: 2 }, { label: "Back · middle", row: 1, col: 2 }, { label: "Back · bottom", row: 2, col: 2 },
] as const;
const KEY = "critterra.team";
type Slot = "eyes" | "ears";
const named = (slot: Slot, cls: CardClass, rng = Math.random) => {
  const list = statParts[slot].filter((p) => p.class === cls);
  return list[Math.floor(rng() * list.length)]!.name;
};
/** Gives eyes/ears a part name (older saves and random teams only have a class). */
const withNames = (t: TeamDef): TeamDef => ({
  ...t,
  critters: t.critters.map((c) => ({
    ...c,
    eyes: { ...c.eyes, name: c.eyes.name ?? named("eyes", c.eyes.class) },
    ears: { ...c.ears, name: c.ears.name ?? named("ears", c.ears.class) },
  })) as TeamDef["critters"],
});
export const randomNamedTeam = (name: string, seed: number) => withNames(randomTeam(name, cards, createRng(seed)));
/** Makes a critter dominant in one class: body, eyes, ears and all 4 cards of that class.
 *  Cards that already match the class are kept; the rest get a random card of that class and part. */
const dominant = (c: CritterDef, cls: CardClass, rng = Math.random): CritterDef => ({
  ...c,
  bodyClass: cls,
  eyes: c.eyes.class === cls ? c.eyes : { class: cls, name: named("eyes", cls, rng) },
  ears: c.ears.class === cls ? c.ears : { class: cls, name: named("ears", cls, rng) },
  cards: Object.fromEntries(PARTS.map((p) => {
    if (byId.get(c.cards[p])?.class === cls) return [p, c.cards[p]];
    const list = cards.filter((k) => k.class === cls && k.part === p);
    return [p, list[Math.floor(rng() * list.length)]!.id];
  })) as CritterDef["cards"],
});
/** Tankier classes stand in front, damage classes further back. */
const FRONT_RANK: Record<CardClass, number> = { plant: 0, reptile: 1, beast: 2, bug: 3, aquatic: 4, bird: 5, mech: 2, dawn: 3, dusk: 3 };
/** Starting formation: one in front, two in the middle column (col 0 = front, facing the enemy). */
type Spot = { row: CritterDef["row"]; col: CritterDef["col"] };
const FORMATION: Spot[] = [{ row: 1, col: 0 }, { row: 0, col: 1 }, { row: 2, col: 1 }];
const autoPlace = (critters: CritterDef[]): CritterDef[] => {
  const order = critters.map((c, i) => i).sort((a, b) => FRONT_RANK[critters[a]!.bodyClass] - FRONT_RANK[critters[b]!.bodyClass]);
  const out = [...critters];
  order.forEach((ci, k) => { out[ci] = { ...critters[ci]!, ...FORMATION[k]! }; });
  return out;
};
/** A random starting team where each critter is pure in its body class, placed by role. */
const dominantTeam = (name: string, seed: number): TeamDef => {
  const t = randomNamedTeam(name, seed);
  return { ...t, critters: autoPlace(t.critters.map((c) => dominant(c, c.bodyClass))) as TeamDef["critters"] };
};

export type StartFn = (team: TeamDef, foe: TeamDef, difficulty: Difficulty) => void;

function load(): TeamDef {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? "") as TeamDef;
    if (t.critters.length === 3 && t.critters.every((c) => PARTS.every((p) => byId.has(c.cards[p])))) return withNames(t);
  } catch { /* first visit */ }
  return dominantTeam("You", Date.now());
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
};

function select(options: { value: string; label: string; group?: string }[], value: string, onChange: (v: string) => void) {
  const s = el("select");
  const groups = new Map<string, HTMLElement>();
  for (const o of options) {
    const opt = el("option", { value: o.value }, o.label);
    if (o.group) {
      if (!groups.has(o.group)) { const g = el("optgroup", { label: o.group }); groups.set(o.group, g); s.append(g); }
      groups.get(o.group)!.append(opt);
    } else s.append(opt);
  }
  s.value = value;
  s.addEventListener("change", () => onChange(s.value));
  return s;
}

/* ---------- card list pieces (Card Explorer page and the card picker modal) ---------- */

type CardFilters = { q: string; cls: string; part: string; cost: string; range: string };
const matches = (k: Card, f: CardFilters) => {
  const q = f.q.trim().toLowerCase();
  return (!q || k.name.toLowerCase().includes(q) || k.partName.toLowerCase().includes(q) || k.text.toLowerCase().includes(q)) &&
    (!f.cls || k.class === f.cls) && (!f.part || k.part === f.part) &&
    (!f.cost || String(k.cost) === f.cost) && (!f.range || k.range === f.range);
};
const cardCell = (k: Card, tag: "div" | "button", current = false) =>
  el(tag, { class: `cell${current ? " current" : ""}` },
    el("div", { class: "range" }, k.range),
    el("div", { class: "partLine" }, classIconCanvas(k.class, 18), el("span", {}, k.partName)),
    cardImg(k));
/** Search + filter selects; the Body Part filter is left out when the part is fixed (card picker). */
const filterBar = (f: CardFilters, onChange: () => void, withPart: boolean) => {
  const filterSelect = (key: keyof CardFilters, all: string, opts: { value: string; label: string }[]) =>
    el("div", { class: "filter" }, select([{ value: "", label: `${all} (All)` }, ...opts.map((o) => ({ ...o, label: `${all}: ${o.label}` }))], f[key], (v) => { f[key] = v; onChange(); }));
  const search = el("input", { type: "search", placeholder: "Search by card name", value: f.q, "aria-label": "Search by card name" }) as HTMLInputElement;
  search.addEventListener("input", () => { f.q = search.value; onChange(); });
  return el("div", { class: "filters" },
    el("div", { class: "search" }, search),
    filterSelect("cls", "Class", CLASSES.map((k) => ({ value: k, label: CLASS_LABEL[k] }))),
    ...(withPart ? [filterSelect("part", "Body Part", PARTS.map((p) => ({ value: p, label: PART_LABEL[p] })))] : []),
    filterSelect("cost", "Energy Cost", [0, 1, 2].map((n) => ({ value: String(n), label: String(n) }))),
    filterSelect("range", "Action Type", [{ value: "melee", label: "Melee" }, { value: "ranged", label: "Ranged" }, { value: "support", label: "Support" }]));
};

const lookOf = (c: CritterDef): Look => lookFromCards(c, (id) => byId.get(id)!);
/** Body class, eyes and ears always follow the 4 cards. */
const fromCards = (c: CritterDef): CritterDef => bodyFromCards(c, (id) => byId.get(id)!.class);

type Page = "team" | "saved" | "explorer";

/** Saved lineups: a whole team (3 Critters and their spots) the player wants to keep. */
const LINEUP_KEY = "critterra.lineups";
type Lineup = { name: string; critters: TeamDef["critters"]; savedAt: number; note?: string; meta?: boolean };
const loadLineups = (): Lineup[] => {
  try {
    const list = JSON.parse(localStorage.getItem(LINEUP_KEY) ?? "[]") as Lineup[];
    return list.filter((l) => l.critters?.length === 3 && l.critters.every((c) => PARTS.every((p) => byId.has(c.cards[p]))));
  } catch { return []; }
};
const storeLineups = (list: Lineup[]) => { try { localStorage.setItem(LINEUP_KEY, JSON.stringify(list)); } catch { /* private mode */ } };
/** Adds each built-in meta lineup to Saved once, by name (deleting one keeps it deleted; new ones still show up). */
const META_KEY = "critterra.metaLineups.v1"; // old flag: the first 5 were added
const META_ADDED = "critterra.metaLineups.added";
const FIRST_META = ["Aroma Bait", "Bird Backline", "Ambush Squad", "Fish Front", "Doom Bait"];
function withMeta(list: Lineup[]): Lineup[] {
  let added: string[];
  try {
    const raw = localStorage.getItem(META_ADDED);
    added = raw ? JSON.parse(raw) as string[] : localStorage.getItem(META_KEY) ? [...FIRST_META] : [];
  } catch { return list; }
  const fresh = META_LINEUPS.filter((m) => !added.includes(m.name));
  if (!fresh.length) return list;
  try { localStorage.setItem(META_ADDED, JSON.stringify([...added, ...fresh.map((m) => m.name)])); } catch { return list; }
  const add = fresh.map((m, i) => ({ ...m, critters: JSON.parse(JSON.stringify(m.critters)) as TeamDef["critters"], savedAt: Date.now() + i, meta: true }));
  const out = [...list, ...add];
  storeLineups(out);
  return out;
}
const sameCritter = (a: CritterDef, b: CritterDef) =>
  a.name === b.name && a.bodyClass === b.bodyClass && a.eyes.name === b.eyes.name && a.ears.name === b.ears.name &&
  a.row === b.row && a.col === b.col && PARTS.every((p) => a.cards[p] === b.cards[p]);
const sameLineup = (a: readonly CritterDef[], b: readonly CritterDef[]) => a.every((c, i) => sameCritter(c, b[i]!));
const copyTeam = (list: readonly CritterDef[]) => JSON.parse(JSON.stringify(list)) as TeamDef["critters"];

export type PreviewFn = (list: Card[], index: number) => void;

// kept across menu visits (e.g. back from the animation preview)
const filters: CardFilters = { q: "", cls: "", part: "", cost: "", range: "" };

export function showMenu(root: HTMLElement, start: StartFn, preview?: PreviewFn) {
  let team = load();
  team = { ...team, critters: team.critters.map(fromCards) as TeamDef["critters"] };
  let difficulty = (localStorage.getItem("critterra.difficulty") as Difficulty) ?? "normal";
  let page: Page = location.hash === "#explorer" ? "explorer" : location.hash === "#saved" ? "saved" : "team";
  let lineups = withMeta(loadLineups());
  const save = () => { team = { ...team, critters: team.critters.map(fromCards) as TeamDef["critters"] }; localStorage.setItem(KEY, JSON.stringify(team)); };
  const go = (p: Page) => { page = p; history.replaceState(null, "", p === "team" ? location.pathname : "#" + p); render(); enter(); };
  /** The new page fades and slides in (only when the page changes, not on every re-render). */
  let enterTimer = 0;
  const enter = () => { root.dataset.enter = "1"; clearTimeout(enterTimer); enterTimer = window.setTimeout(() => delete root.dataset.enter, 420); };

  /* ---------- shell ---------- */

  const render = () => {
    const nav = el("nav", { class: "nav" },
      el("div", { class: "logo" }, "Critterra"),
      ...(["team", "saved", "explorer"] as Page[]).map((p) => {
        const a = el("button", { class: `link${page === p ? " on" : ""}` }, p === "team" ? "Team" : p === "saved" ? `Saved (${lineups.length})` : "Card Explorer");
        a.addEventListener("click", () => go(p));
        return a;
      }),
      el("div", { class: "spacer" }),
      mmrBadge(),
      battleButton(),
    );
    const onTeam = page === "team";
    root.replaceChildren(nav, onTeam ? teamPage() : page === "saved" ? savedPage() : explorerPage());
    root.className = onTeam ? "isTeam" : "isExplorer";
  };

  const mmrBadge = () => {
    const r = loadRating(), t = tierOf(r.mmr);
    return el("div", { class: "mmr", title: `Best ${r.best} · ${r.wins}W ${r.losses}L ${r.draws}D` },
      el("span", { class: "tier", style: `--tier:${t.color}` }, t.name), el("b", {}, String(r.mmr)), el("small", {}, `${r.wins}W ${r.losses}L`));
  };

  /* ---------- saved lineups ---------- */

  const saveLineup = () => {
    if (lineups.some((l) => sameLineup(l.critters, team.critters))) return;
    let n = lineups.length + 1;
    while (lineups.some((l) => l.name === `Lineup ${n}`)) n++;
    lineups = [{ name: `Lineup ${n}`, critters: copyTeam(team.critters), savedAt: Date.now() }, ...lineups];
    storeLineups(lineups);
  };

  /** Read-only 3x3 board of a lineup (right column = front). */
  const miniBoard = (list: readonly CritterDef[]) => {
    const board = el("div", { class: "formation mini", "aria-hidden": "true" });
    for (const row of [0, 1, 2] as const) for (const col of [2, 1, 0] as const) {
      const at = list.findIndex((c) => c.row === row && c.col === col);
      const c = list[at];
      board.append(el("span", { class: `spot${c ? " taken" : ""}`, ...(c ? { style: `--cls:${hex(CLASS_COLOR[c.bodyClass])}` } : {}) }, c ? String(at + 1) : ""));
    }
    return board;
  };

  const savedPage = () => {
    const grid = el("div", { class: "lineupGrid" });
    if (!lineups.length) grid.append(el("p", { class: "empty" }, "No saved lineups yet. On the Team page, press Save lineup to keep your whole team here."));
    lineups.forEach((l, k) => {
      const inUse = sameLineup(l.critters, team.critters);
      const name = el("input", { value: l.name, maxlength: "20", "aria-label": "Lineup name" }) as HTMLInputElement;
      name.addEventListener("change", () => { lineups[k] = { ...l, name: name.value.trim() || l.name }; storeLineups(lineups); render(); });
      const members = el("div", { class: "lineupMembers" }, ...l.critters.map((c, i) => {
        const pic = critterCanvas(lookOf(c), 130, 92, 0.64, 1);
        pic.className = "preview";
        const spot = SPOTS.find((s) => s.row === c.row && s.col === c.col);
        return el("div", { class: "member", style: `--cls:${hex(CLASS_COLOR[c.bodyClass])}` },
          pic,
          el("div", { class: "memberName" }, el("span", { class: "num" }, String(i + 1)), classIconCanvas(c.bodyClass, 18), el("b", {}, c.name)),
          el("small", {}, spot?.label ?? ""),
          el("ul", { class: "partList" }, ...PARTS.map((p) => el("li", {}, el("span", {}, PART_LABEL[p]), ` ${byId.get(c.cards[p])!.name}`))));
      }));
      const use = el("button", { class: `useBtn${inUse ? " on" : ""}`, title: "Replace your current team with this lineup" }, inUse ? "In use" : "Use lineup");
      use.addEventListener("click", () => { team = { ...team, critters: copyTeam(l.critters) }; save(); go("team"); });
      const del = el("button", { class: "ghost small" }, "Delete");
      del.addEventListener("click", () => { lineups = lineups.filter((_, j) => j !== k); storeLineups(lineups); render(); });
      grid.append(el("section", { class: "lineupCard" },
        el("div", { class: "lineupHead" }, l.meta ? el("span", { class: "metaTag", title: "Built-in lineup found by AI vs AI battles" }, "META") : "", name, inUse ? el("span", { class: "inTeam" }, "Current team") : "", miniBoard(l.critters)),
        l.note ? el("p", { class: "lineupNote" }, l.note) : "",
        members,
        el("div", { class: "lineupActions" }, use, del)));
    });
    return el("main", { class: "saved" },
      el("header", { class: "pageHead" }, el("div", {}, el("h1", {}, "Saved Lineups"),
        el("p", {}, "Whole teams you saved: 3 Critters with their parts and formation. Use one to load it as your team."))),
      grid);
  };

  const battleButton = () => {
    const b = el("button", { class: "battle" }, "Battle!");
    b.addEventListener("click", () => {
      const spots = new Set(team.critters.map((c) => `${c.row}-${c.col}`));
      if (spots.size < 3) { page = "team"; render(); root.querySelector(".error")!.textContent = "Two Critters are on the same spot. Move one."; return; }
      save();
      start(team, randomNamedTeam("AI", Date.now() + 1), difficulty);
    });
    return b;
  };

  /* ---------- team ---------- */

  const teamPage = () => {
    const diff = select([{ value: "easy", label: "Easy" }, { value: "normal", label: "Normal" }, { value: "hard", label: "Hard" }], difficulty, (v) => {
      difficulty = v as Difficulty; localStorage.setItem("critterra.difficulty", v);
    });
    const rnd = el("button", { class: "ghost" }, "Random team");
    rnd.addEventListener("click", () => { team = dominantTeam("You", Date.now()); save(); render(); });
    const grid = el("div", { class: "teamGrid" });
    team.critters.forEach((c, i) => grid.append(panel(c, i)));
    const auto = el("button", { class: "ghost", title: "Tanks in front, damage dealers behind" }, "Auto position");
    auto.addEventListener("click", () => { team = { ...team, critters: autoPlace(team.critters) as TeamDef["critters"] }; moving = null; save(); render(); });
    const isSaved = lineups.some((l) => sameLineup(l.critters, team.critters));
    const saveBtn = el("button", { class: `ghost${isSaved ? " done" : ""}`, title: isSaved ? "This lineup is already in Saved" : "Keep this whole team (3 Critters and formation) in Saved" }, isSaved ? "Lineup saved" : "Save lineup");
    saveBtn.addEventListener("click", () => { saveLineup(); render(); });
    return el("main", { class: "team" },
      el("header", { class: "pageHead" },
        el("div", {}, el("h1", {}, "Your Team"), el("p", {}, "Build 3 Critters. Each part gives 2 copies of its card. Click a card to swap it.")),
        el("div", { class: "actions" }, el("p", { class: "error" }), formation(), auto, saveBtn, rnd, el("label", { class: "ai" }, "AI ", diff))),
      grid);
  };

  /** 3x3 formation board: click a Critter, then a spot (swaps when the spot is taken). Right column = front. */
  let moving: number | null = null;
  const formation = () => {
    const board = el("div", { class: "formation", role: "grid", "aria-label": "Formation" });
    for (const row of [0, 1, 2] as const) for (const col of [2, 1, 0] as const) {
      const at = team.critters.findIndex((c) => c.row === row && c.col === col);
      const c = team.critters[at];
      const cell = el("button", {
        class: `spot${c ? " taken" : ""}${at === moving && at >= 0 ? " moving" : ""}`,
        title: `${["Front", "Middle", "Back"][col]} · ${["top", "middle", "bottom"][row]}${c ? ": " + c.name : ""}`,
        ...(c ? { style: `--cls:${hex(CLASS_COLOR[c.bodyClass])}` } : {}),
      }, c ? String(at + 1) : "");
      cell.addEventListener("click", () => {
        if (moving === null) { if (c) { moving = at; render(); } return; }
        if (at === moving) { moving = null; render(); return; }
        const from = team.critters[moving]!;
        const list = [...team.critters];
        if (c) list[at] = { ...c, row: from.row, col: from.col };
        list[moving] = { ...from, row, col };
        team = { ...team, critters: list as TeamDef["critters"] };
        moving = null; save(); render();
      });
      board.append(cell);
    }
    return el("div", { class: "formationBox" },
      el("span", { class: "formationLabel" }, moving === null ? "Formation" : "Pick a spot", el("small", {}, "back · front ▸")), board);
  };

  const panel = (c: CritterDef, i: number) => {
    const set = (patch: Partial<CritterDef>) => { team.critters[i] = { ...c, ...patch }; save(); render(); };
    const box = el("section", { class: "panel", style: `--cls:${hex(CLASS_COLOR[c.bodyClass])}` });
    const name = el("input", { value: c.name, maxlength: "14", "aria-label": "Critter name" }) as HTMLInputElement;
    name.addEventListener("change", () => set({ name: name.value || `Critter ${i + 1}` }));
    const spot = SPOTS.findIndex((s) => s.row === c.row && s.col === c.col);
    const stats = critterStats(fromCards(c), PARTS.map((p) => byId.get(c.cards[p])!.class));
    const look = lookOf(c);
    const field = (label: string, s: HTMLSelectElement) => el("label", { class: "field" }, el("span", {}, label), s);

    const fields = el("div", { class: "fields" },
      field("Spot", select(SPOTS.map((s, k) => ({ value: String(k), label: s.label })), String(spot), (v) => { const s = SPOTS[Number(v)]!; set({ row: s.row, col: s.col }); })),
      // body, eyes and ears come from the cards (shown, not picked): body = the class most cards share
      ...([["Body", SECRET_LABEL[look.body] ?? CLASS_LABEL[look.body]], ["Eyes", look.eyesName ?? "-"], ["Ears", look.earsName ?? "-"]] as const)
        .map(([k, v]) => el("div", { class: "field fromCards", title: "From this Critter's cards" }, el("span", {}, k), el("span", { class: "value" }, v))),
    );
    const statLine = el("div", { class: "stats" },
      ...([["HP", maxHpOf(stats)], ["Speed", stats.speed], ["Skill", stats.skill], ["Morale", stats.morale]] as const)
        .map(([k, v]) => el("span", {}, el("b", {}, String(v)), k)));

    const preview = critterCanvas(look, 150, 104, 0.74, 1);
    preview.className = "preview";
    const icon = classIconCanvas(c.bodyClass, 26);
    icon.className = "clsIcon";

    const cardGrid = el("div", { class: "cards" });
    for (const p of PARTS) {
      const card = byId.get(c.cards[p])!;
      const btn = el("button", { class: "slot", title: `${PART_LABEL[p]}: click to change`, "data-slot": `${i}-${p}` },
        el("span", { class: "slotLabel" }, `${PART_LABEL[p]} · `, el("b", {}, card.partName)), el("span", { class: "cardBox" }, cardImg(card)));
      btn.addEventListener("click", () => cardPicker(i, p));
      cardGrid.append(btn);
    }

    box.append(
      el("div", { class: "panelHead" }, el("span", { class: "num" }, String(i + 1)), name, icon),
      el("div", { class: "body" }, el("div", { class: "stage" }, preview, statLine), fields),
      cardGrid,
    );
    return box;
  };

  /* ---------- card picker (modal over the Team page) ---------- */

  /** Opens a modal with every card of this part; clicking one puts it on Critter i. Esc, ✕ or the backdrop closes it. */
  const cardPicker = (i: number, part: Part) => {
    const c = team.critters[i]!;
    const current = c.cards[part];
    const f: CardFilters = { q: "", cls: "", part, cost: "", range: "" };
    const results = el("div", { class: "cardGrid" });
    const count = el("span", { class: "count" });
    const back = el("div", { class: "modalBack" });
    const refocus = () => root.querySelector<HTMLElement>(`[data-slot="${i}-${part}"]`)?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(); refocus(); } };
    const close = () => { back.remove(); document.removeEventListener("keydown", onKey); };
    const choose = (k: Card) => {
      close();
      if (k.id !== current) {
        const cr = team.critters[i]!;
        team.critters[i] = { ...cr, cards: { ...cr.cards, [part]: k.id } };
        save(); render();
      }
      refocus();
    };
    const draw = () => {
      const list = cards.filter((k) => matches(k, f));
      count.textContent = `${list.length} card${list.length === 1 ? "" : "s"}`;
      results.replaceChildren(...list.map((k) => {
        const cell = cardCell(k, "button", k.id === current);
        cell.title = k.id === current ? "In use" : `Use ${k.name}`;
        cell.addEventListener("click", () => choose(k));
        return cell;
      }));
      if (!list.length) results.append(el("p", { class: "empty" }, "No cards match these filters."));
    };
    const x = el("button", { class: "modalClose", title: "Close (Esc)", "aria-label": "Close" }, "✕");
    x.addEventListener("click", () => { close(); refocus(); });
    const bar = filterBar(f, draw, false);
    back.addEventListener("click", (e) => { if (e.target === back) { close(); refocus(); } });
    back.append(el("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": `Choose a ${PART_LABEL[part]} card` },
      el("header", { class: "modalHead" },
        el("span", { class: "num", style: `--cls:${hex(CLASS_COLOR[c.bodyClass])}` }, String(i + 1)),
        el("div", {}, el("h2", {}, `Choose a ${PART_LABEL[part]} card for ${c.name}`),
          el("p", {}, "Click a card to use it. The part also changes how your Critter looks.")),
        x),
      bar,
      el("div", { class: "modalBody" }, el("div", { class: "divider" }, count), results)));
    draw();
    root.append(back);
    document.addEventListener("keydown", onKey);
    bar.querySelector("input")?.focus();
    results.querySelector(".current")?.scrollIntoView({ block: "center" });
  };

  /* ---------- card explorer ---------- */

  const explorerPage = () => {
    const results = el("div", { class: "cardGrid" });
    const count = el("span", { class: "count" });
    const draw = () => {
      const list = cards.filter((k) => matches(k, filters));
      count.textContent = `${list.length} card${list.length === 1 ? "" : "s"}`;
      results.replaceChildren(...list.map((k) => {
        const cell = cardCell(k, "div");
        if (preview) {
          const b = el("button", { class: "animBtn", title: "Play this card's battle animation" }, "▶ Animation");
          b.addEventListener("click", () => preview(list, list.indexOf(k)));
          cell.append(b);
        }
        return cell;
      }));
      if (!list.length) results.append(el("p", { class: "empty" }, "No cards match these filters."));
    };
    const head = el("header", { class: "exHead" },
      el("h1", {}, el("span", { class: "deck" }), "Card Explorer"),
      el("p", {}, "Browse every Critterra card. Study the cost, attack, shield and effect of each one to plan your team."));
    draw();
    return el("main", { class: "explorer" }, el("div", { class: "wrap" }, head, filterBar(filters, draw, true), el("div", { class: "divider" }, count), results));
  };

  render();
}

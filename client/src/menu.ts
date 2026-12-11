// Menu pages (plain DOM): top nav, Team builder and Card Explorer.
import { createRng, critterStats, maxHpOf, randomTeam, type Card, type CardClass, type CritterDef, type Difficulty, type Part, type TeamDef } from "@game/engine";
import data from "../../data/cards.json";
import statParts from "../../data/statParts.json";
import { cardImg } from "./cardArt";
import { classIconCanvas, critterCanvas, type Look } from "./critterArt";
import { CLASS_COLOR, CLASS_LABEL, hex } from "./theme";

const cards = data.cards as Card[];
const byId = new Map(cards.map((c) => [c.id, c]));
const CLASSES: CardClass[] = ["aquatic", "beast", "bird", "bug", "plant", "reptile"];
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

const lookOf = (c: CritterDef): Look => ({
  body: c.bodyClass, eyes: c.eyes.class, ears: c.ears.class, eyesName: c.eyes.name, earsName: c.ears.name,
  parts: Object.fromEntries(PARTS.map((p) => { const k = byId.get(c.cards[p])!; return [p, { cls: k.class, name: k.partName }]; })) as Look["parts"],
});

type Pick = { critter: number; part: Part };
type Page = "team" | "explorer";

export type PreviewFn = (list: Card[], index: number) => void;

// kept across menu visits (e.g. back from the animation preview)
const filters = { q: "", cls: "", part: "", cost: "", range: "" };

export function showMenu(root: HTMLElement, start: StartFn, preview?: PreviewFn) {
  let team = load();
  let difficulty = (localStorage.getItem("critterra.difficulty") as Difficulty) ?? "normal";
  let page: Page = location.hash === "#explorer" ? "explorer" : "team";
  let pick: Pick | null = null;
  const save = () => localStorage.setItem(KEY, JSON.stringify(team));
  const go = (p: Page) => { page = p; pick = null; filters.part = ""; history.replaceState(null, "", p === "explorer" ? "#explorer" : location.pathname); render(); };

  /* ---------- shell ---------- */

  const render = () => {
    const nav = el("nav", { class: "nav" },
      el("div", { class: "logo" }, "Critterra"),
      ...(["team", "explorer"] as Page[]).map((p) => {
        const a = el("button", { class: `link${page === p && !pick ? " on" : ""}` }, p === "team" ? "Team" : "Card Explorer");
        a.addEventListener("click", () => go(p));
        return a;
      }),
      el("div", { class: "spacer" }),
      battleButton(),
    );
    const onTeam = page === "team" && !pick;
    root.replaceChildren(nav, onTeam ? teamPage() : explorerPage());
    root.className = onTeam ? "isTeam" : "isExplorer";
  };

  const battleButton = () => {
    const b = el("button", { class: "battle" }, "Battle!");
    b.addEventListener("click", () => {
      const spots = new Set(team.critters.map((c) => `${c.row}-${c.col}`));
      if (spots.size < 3) { page = "team"; pick = null; render(); root.querySelector(".error")!.textContent = "Two Critters are on the same spot. Move one."; return; }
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
    return el("main", { class: "team" },
      el("header", { class: "pageHead" },
        el("div", {}, el("h1", {}, "Your Team"), el("p", {}, "Build 3 Critters. Each part gives 2 copies of its card. Click a card to swap it.")),
        el("div", { class: "actions" }, el("p", { class: "error" }), formation(), auto, rnd, el("label", { class: "ai" }, "AI ", diff))),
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
    const stats = critterStats(c, PARTS.map((p) => byId.get(c.cards[p])!.class));
    const field = (label: string, s: HTMLSelectElement) => el("label", { class: "field" }, el("span", {}, label), s);

    const fields = el("div", { class: "fields" },
      field("Body", select(CLASSES.map((k) => ({ value: k, label: CLASS_LABEL[k] })), c.bodyClass, (v) => set(dominant(c, v as CardClass)))),
      field("Spot", select(SPOTS.map((s, k) => ({ value: String(k), label: s.label })), String(spot), (v) => { const s = SPOTS[Number(v)]!; set({ row: s.row, col: s.col }); })),
      ...(["eyes", "ears"] as Slot[]).map((slot) => {
        const opts = statParts[slot].map((p) => ({ value: p.name, label: p.name, group: CLASS_LABEL[p.class as CardClass] }));
        return field(slot === "eyes" ? "Eyes" : "Ears", select(opts, c[slot].name ?? "", (v) => {
          const p = statParts[slot].find((x) => x.name === v)!;
          set({ [slot]: { class: p.class as CardClass, name: p.name } });
        }));
      }),
    );
    const statLine = el("div", { class: "stats" },
      ...([["HP", maxHpOf(stats)], ["Speed", stats.speed], ["Skill", stats.skill], ["Morale", stats.morale]] as const)
        .map(([k, v]) => el("span", {}, el("b", {}, String(v)), k)));

    const preview = critterCanvas(lookOf(c), 150, 104, 0.95, 1);
    preview.className = "preview";
    const icon = classIconCanvas(c.bodyClass, 26);
    icon.className = "clsIcon";

    const cardGrid = el("div", { class: "cards" });
    for (const p of PARTS) {
      const card = byId.get(c.cards[p])!;
      const btn = el("button", { class: "slot", title: `${PART_LABEL[p]}: click to change` },
        el("span", { class: "slotLabel" }, `${PART_LABEL[p]} · `, el("b", {}, card.partName)), el("span", { class: "cardBox" }, cardImg(card)));
      btn.addEventListener("click", () => { pick = { critter: i, part: p }; filters.part = p; render(); });
      cardGrid.append(btn);
    }

    box.append(
      el("div", { class: "panelHead" }, el("span", { class: "num" }, String(i + 1)), name, icon),
      el("div", { class: "body" }, el("div", { class: "stage" }, preview, statLine), fields),
      cardGrid,
    );
    return box;
  };

  /* ---------- card explorer ---------- */

  const explorerPage = () => {
    const results = el("div", { class: "cardGrid" });
    const count = el("span", { class: "count" });
    const draw = () => {
      const q = filters.q.trim().toLowerCase();
      const list = cards.filter((k) =>
        (!q || k.name.toLowerCase().includes(q) || k.partName.toLowerCase().includes(q) || k.text.toLowerCase().includes(q)) &&
        (!filters.cls || k.class === filters.cls) && (!filters.part || k.part === filters.part) &&
        (!filters.cost || String(k.cost) === filters.cost) && (!filters.range || k.range === filters.range));
      count.textContent = `${list.length} card${list.length === 1 ? "" : "s"}`;
      const current = pick ? team.critters[pick.critter]!.cards[pick.part] : "";
      results.replaceChildren(...list.map((k) => {
        const cell = el(pick ? "button" : "div", { class: `cell${k.id === current ? " current" : ""}` },
          el("div", { class: "range" }, k.range),
          el("div", { class: "partLine" }, classIconCanvas(k.class, 18), el("span", {}, k.partName)),
          cardImg(k));
        if (!pick && preview) {
          const b = el("button", { class: "animBtn", title: "Play this card's battle animation" }, "▶ Animation");
          b.addEventListener("click", () => preview(list, list.indexOf(k)));
          cell.append(b);
        }
        if (pick) cell.addEventListener("click", () => {
          const p = pick!;
          const cr = team.critters[p.critter]!;
          team.critters[p.critter] = { ...cr, cards: { ...cr.cards, [p.part]: k.id } };
          save(); pick = null; filters.part = ""; render();
        });
        return cell;
      }));
      if (!list.length) results.append(el("p", { class: "empty" }, "No cards match these filters."));
    };
    const filterSelect = (key: keyof typeof filters, all: string, opts: { value: string; label: string }[], locked = false) => {
      const s = select([{ value: "", label: `${all} (All)` }, ...opts.map((o) => ({ ...o, label: `${all}: ${o.label}` }))], filters[key], (v) => { filters[key] = v; draw(); });
      s.disabled = locked;
      return el("div", { class: "filter" }, s);
    };
    const search = el("input", { type: "search", placeholder: "Search by card name", value: filters.q, "aria-label": "Search by card name" }) as HTMLInputElement;
    search.addEventListener("input", () => { filters.q = search.value; draw(); });

    let head: HTMLElement;
    if (pick) {
      const cr = team.critters[pick.critter]!;
      const cancel = el("button", { class: "ghost" }, "Cancel");
      cancel.addEventListener("click", () => { pick = null; filters.part = ""; render(); });
      head = el("header", { class: "exHead pickHead" },
        el("h1", {}, `Choose a ${PART_LABEL[pick.part]} card for ${cr.name}`),
        el("p", {}, "Click a card to use it. The part also changes how your Critter looks."), cancel);
    } else {
      head = el("header", { class: "exHead" },
        el("h1", {}, el("span", { class: "deck" }), "Card Explorer"),
        el("p", {}, "Browse every Critterra card. Study the cost, attack, shield and effect of each one to plan your team."));
    }
    const bar = el("div", { class: "filters" },
      el("div", { class: "search" }, search),
      filterSelect("cls", "Class", CLASSES.map((k) => ({ value: k, label: CLASS_LABEL[k] }))),
      filterSelect("part", "Body Part", PARTS.map((p) => ({ value: p, label: PART_LABEL[p] })), !!pick),
      filterSelect("cost", "Energy Cost", [0, 1, 2].map((n) => ({ value: String(n), label: String(n) }))),
      filterSelect("range", "Action Type", [{ value: "melee", label: "Melee" }, { value: "ranged", label: "Ranged" }, { value: "support", label: "Support" }]));
    draw();
    return el("main", { class: "explorer" }, el("div", { class: "wrap" }, head, bar, el("div", { class: "divider" }, count), results));
  };

  render();
}

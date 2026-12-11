import { describe, expect, it } from "vitest";
import data from "../../data/cards.json";
import type { Card, CardClass, Part } from "../src/cards";
import { bodyFromCards, mostCardClass } from "../src/rules";
import type { CritterDef } from "../src/types";

const cards = data.cards as Card[];
const classOf = (id: string) => cards.find((c) => c.id === id)!.class;
const pick = (cls: CardClass, part: Part) => cards.find((c) => c.class === cls && c.part === part)!.id;
const def = (h: CardClass, m: CardClass, b: CardClass, t: CardClass): CritterDef => ({
  name: "x", bodyClass: "bird", eyes: { class: "bird" }, ears: { class: "bird" }, row: 0, col: 0,
  cards: { horn: pick(h, "horn"), mouth: pick(m, "mouth"), back: pick(b, "back"), tail: pick(t, "tail") },
});

describe("body from cards", () => {
  it("body class = the class most cards share; eyes from the mouth card, ears from the horn card", () => {
    const d = bodyFromCards(def("plant", "aquatic", "plant", "plant"), classOf);
    expect(d.bodyClass).toBe("plant");
    expect(d.eyes.class).toBe("aquatic");
    expect(d.ears.class).toBe("plant");
    expect(bodyFromCards(def("bird", "bird", "bird", "beast"), classOf).bodyClass).toBe("bird");
  });
  it("a 2-2 split of a secret class's parents makes the secret class", () => {
    expect(mostCardClass(def("reptile", "aquatic", "aquatic", "reptile"), classOf)).toBe("dusk");
    expect(mostCardClass(def("plant", "bird", "plant", "bird"), classOf)).toBe("dawn");
    expect(mostCardClass(def("bug", "bug", "beast", "beast"), classOf)).toBe("mech");
  });
  it("any other tie goes to the back card", () => {
    expect(mostCardClass(def("beast", "beast", "reptile", "reptile"), classOf)).toBe("reptile");
    expect(mostCardClass(def("beast", "bug", "plant", "aquatic"), classOf)).toBe("plant");
  });
});

import { describe, expect, it } from "vitest";
import data from "../../data/cards.json";
import reference from "../../docs/reference/classicCards.json";
import { validateCards, type Card } from "../src/cards";

const cards = data.cards as Card[];

describe("cards.json", () => {
  it("has all 132 cards", () => {
    expect(cards).toHaveLength(132);
    expect(data.count).toBe(132);
  });

  it("passes the engine validator", () => {
    expect(validateCards(cards)).toEqual([]);
  });

  it("matches the official class, part, range, cost, attack and shield of every card", () => {
    const byId = new Map(cards.map((c) => [c.id, c]));
    for (const r of reference.cards) {
      const c = byId.get(r.newId);
      expect(c, r.newId).toBeDefined();
      expect([c!.class, c!.part, c!.range, c!.cost, c!.attack, c!.shield]).toEqual([r.class, r.part, r.range, r.cost, r.attack, r.shield]);
    }
  });

  it("uses no reference names", () => {
    const refNames = new Set(reference.cards.map((r) => r.name.toLowerCase()));
    expect(cards.filter((c) => refNames.has(c.name.toLowerCase())).map((c) => c.name)).toEqual([]);
    const refParts = new Set(reference.cards.map((r) => r.partName.toLowerCase()));
    expect(cards.filter((c) => refParts.has(c.partName.toLowerCase())).map((c) => c.partName)).toEqual([]);
    expect(cards.filter((c) => /axie/i.test(c.text)).map((c) => c.id)).toEqual([]);
  });

  it("gives every card a unique part name", () => {
    const names = cards.map((c) => c.partName);
    expect(new Set(names).size).toBe(names.length);
  });
});

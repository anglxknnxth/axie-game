// A critter's whole look comes from its 4 cards: body class (the class most cards share, or a secret class for a
// 2-2 split of its parents), eyes from the mouth card, ears from the horn card. Each card always gives the same
// eye or ear design of its class.
import { bodyFromCards, type Card, type CardClass, type CritterDef } from "@game/engine";
import statParts from "../../data/statParts.json";
import type { Look } from "./critterArt";

const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** The eye or ear design a card gives (one of its class's designs, always the same for that card). */
export function faceName(slot: "eyes" | "ears", cls: CardClass, cardId: string): string | undefined {
  const list = statParts[slot].filter((p) => p.class === cls);
  return list.length ? list[hash(`${slot}:${cardId}`) % list.length]!.name : undefined;
}

export function lookFromCards(def: CritterDef, cardOf: (id: string) => Card): Look {
  const d = bodyFromCards(def, (id) => cardOf(id).class);
  const part = (p: keyof CritterDef["cards"]) => { const k = cardOf(def.cards[p]); return { cls: k.class, name: k.id }; };
  return {
    body: d.bodyClass, eyes: d.eyes.class, ears: d.ears.class,
    eyesName: faceName("eyes", d.eyes.class, def.cards.mouth), earsName: faceName("ears", d.ears.class, def.cards.horn),
    parts: { horn: part("horn"), mouth: part("mouth"), back: part("back"), tail: part("tail") },
  };
}

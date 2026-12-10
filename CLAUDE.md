# Axie-style Card Battler — Project Context

Handoff galing sa Claude chat (Dec 11, 2026). Basahin ito, `docs/GAME_DESIGN.md`, at `data/cards.json` bago magsimula.

## Goal

Original na 3v3 turn-based card battler na **kapareho ng gameplay ng Axie Infinity: Classic (v2)**: class triangle, body-part cards, energy, combos/chains, Last Stand, status effects, Blood Moon.

**Rule:** gameplay/mechanics lang ang ginagaya. **Original dapat** ang creature art, animations, pangalan ng game, creatures, at cards — walang kopya ng Axie assets, characters, logo, o branding (IP ng Sky Mavis).

## Owner

Angel — senior full-stack web dev (TypeScript/JS). Kausapin sa Taglish. Plan muna bago gumawa ng files; humingi ng go signal bago mag-scaffold.

## Files

- `docs/GAME_DESIGN.md` — mechanics, formulas, stats, status effects, round flow.
- `data/cards.json` — 131 Classic cards: name, class, cost, attack, shield, effect. `classSource: "inferred"` = hindi pa verified (karamihan Aquatic at Bug).

## Plan (napagkasunduan)

0. **Data completion** — body part + part name, melee/ranged tag, i-verify Aquatic/Bug classes, i-convert ang effect text sa structured triggers/conditions/actions.
1. **Setup** — TypeScript + Vite + Phaser 3 (recommended, pending decision). Monorepo: `engine/` (pure TS, seeded RNG, Vitest), `client/` (Phaser renderer na nagpe-play ng event log), `server/` (PvP, later).
2. **Battle engine** — models; round pipeline (energy → draw → planning → speed sort → shields → attacks → end-of-round ticks → Blood Moon); damage pipeline (same-class → class advantage → combo → card effect → buffs → crit → shield → HP); targeting; data-driven effects; event log output.
3. **Lahat ng 131 cards** — batch by effect type, may unit test bawat card.
4. **AI opponent** — heuristic muna, simulation-based later.
5. **Client** — battle screen, hand, card selection per creature, planning timer, animated event playback.
6. **Art & animation** — original modular SVG creatures (6 parts, style per class); procedural idle/lunge/hit/shield/crit/last-stand/death.
7. **Polish** — team builder, SFX, balance tuning, optional PvP.

**Milestones:** (1) terminal battle sim → (2) playable vs AI with placeholders → (3) real art + animations → (4) online PvP (optional).

## Known gaps / uncertain

- HP formula, crit chance, Last Stand chance/ticks, max energy (10): community/estimated — tune sa playtesting.
- Blood Moon: flat −50 HP simula round 10 vs. increasing per round — pipiliin pa.
- Exact effect timing (shield apply, poison tick, simultaneous effects) at grid distances — kailangang idefine.
- Wala pang item cards, art, o sound.

## Decisions (Dec 11, 2026)

1. **Stack:** TypeScript + Vite + Phaser 3, npm workspaces (`engine/`, `client/`). Engine = pure TS + Vitest.
2. **Vs AI lang.** Walang multiplayer/server for now.
3. **Pangalan:** "Critterra", creatures = "Critters". Si Claude na bahala sa naming/theme.
4. **Art:** chibi creatures na may 6 na modular parts, style per class, gawa sa code (SVG).
5. **"Close sa original":** gusto ni Angel na halos kapareho ng Axie Classic. Kaya pareho ang mechanics, numbers (cost/attack/shield), effects, at overall feel. Pero original pa rin ang pangalan, wording, at art ng cards at creatures (IP rule sa taas). Si Claude na magdedesisyon; huwag nang magtanong.

## Status

- Scaffold done: `npm test` (engine), `npm run dev` (client), `npm run typecheck`.

## Next step

Phase 0: original na pangalan per card (same stats/effect), body part + part name, melee/ranged, verify Aquatic/Bug, structured effects.

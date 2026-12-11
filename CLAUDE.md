# Axie-style Card Battler — Project Context

Handoff galing sa Claude chat (Dec 11, 2026). Basahin ito, `docs/GAME_DESIGN.md`, at `data/cards.json` bago magsimula.

## Goal

Original na 3v3 turn-based card battler na **kapareho ng gameplay ng Axie Infinity: Classic (v2)**: class triangle, body-part cards, energy, combos/chains, Last Stand, status effects, Blood Moon.

**Rule:** gameplay/mechanics lang ang ginagaya. **Original dapat** ang creature art, animations, pangalan ng game, creatures, at cards — walang kopya ng Axie assets, characters, logo, o branding (IP ng Sky Mavis).

## Owner

Angel — senior full-stack web dev (TypeScript/JS). Kausapin sa Taglish. Plan muna bago gumawa ng files; humingi ng go signal bago mag-scaffold.

## Files

- `docs/GAME_DESIGN.md` — mechanics, formulas, stats, status effects, round flow.
- `data/cards.json` — 132 **original** cards (Critterra names; class, part, range, cost, attack, shield, effect = official Classic). Fields: part, partName, range (melee/ranged/support), family (same-name combos), text (UI), effects (structured, types in `engine/src/cards.ts`).
- `docs/reference/classicCards.json` — official Classic data galing sa classic.axieinfinity.com/explorer/cards (JS bundle, set ids -02..-12; ang -14..-24 ay ibang variant, hindi ginamit). Sky Mavis names: dev/test only, never sa client. `newId` = katapat na card natin.
- `engine/src/` — `rules.ts` (lahat ng tunable numbers), `battle.ts` (engine), `cards.ts` (card types + validator), `types.ts`, `randomPlay.ts` (random teams/plans). `npm run sim -- [seed] [--quiet] [--many N]`.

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
- Blood Moon: napili na (Dec 11): 50 sa round 10, +30 bawat round.
- Exact effect timing (shield apply, poison tick, simultaneous effects) at grid distances — kailangang idefine.
- Wala pang item cards, art, o sound.

## Decisions (Dec 11, 2026)

1. **Stack:** TypeScript + Vite + Phaser 3, npm workspaces (`engine/`, `client/`). Engine = pure TS + Vitest.
2. **Vs AI lang.** Walang multiplayer/server for now.
3. **Pangalan:** "Critterra", creatures = "Critters". Si Claude na bahala sa naming/theme.
4. **Art:** chibi creatures na may 6 na modular parts, style per class, gawa sa code (SVG).
5. **"Close sa original":** gusto ni Angel na halos kapareho ng Axie Classic. Kaya pareho ang mechanics, numbers (cost/attack/shield), effects, at overall feel. Pero original pa rin ang pangalan, wording, at art ng cards at creatures (IP rule sa taas). Si Claude na magdedesisyon; huwag nang magtanong.

## Status

- Scaffold done: `npm test` (engine), `npm run dev` (client), `npm run typecheck`, `npm run sim`.
- Phase 0 done (Dec 11): cards verified vs official explorer (3 class fixes, stats/parts/ranges/effects updated, +Aqua Vitality = 132).
- Phase 2 done (Dec 11): engine + terminal sim + 20 tests; 2000-battle fuzz ok.
- Engine decisions (tune sa `rules.ts`): stats = base + 6 part bonuses; maxHP = 150 + HP×6; crit = morale/457; Last Stand (Dec 11, galing axieyeti community guide): pasok kung overflow ≤ HP bago ang tama × Morale/100, ticks 1 / 2 (Morale 32+) / 3 (52+) / 4 (62+) / 5 (71+), −1 bawat card na nilaro, −2 bawat tama, −1 sa dulo ng round (round-end ay desisyon natin); poison = 2×stacks after every action (sinuman); Blood Moon: 50 sa dulo ng round 10, +30 bawat round (community guides), walang Last Stand; Stun = mamimiss lang ang susunod na atake; 0-attack cards hindi tumatama; Aroma > target rules; draw kapag round 30.
- "comboed with 2 or more cards" = combo 3.
- Card review ni Angel (Dec 11, review page sa claude.ai artifact "Critterra card review", db collection `reviews`): Fear/Stun = buong card ang mamimiss (walang atake at walang card effect, pati support cards; 1 stack = 1 card), maliban sa card na may `alwaysWorks` (Fresh Bloom). Everything Volley = bawas HP pagkatapos tumama. Poison = buong laro hanggang matanggal ng cleanse (Fresh Bloom, Morning Dew). Frontline heal/cleanse = kakampi sa harap niya, sarili kapag siya ang nasa harap. Rocket Pounce = check sa simula lang ng round.
- Target lock (Dec 11, gaya ng Classic): isang target bawat Critter bawat round. Ang unang targeting effect sa mga nilaro niyang card (ayon sa play order, kung pasado ang condition) ang pumipili; lahat ng card niya tatama doon; pipili lang ulit kapag namatay ang target (`lockedTarget` sa battle.ts, may 3 tests).
- Costs: naibalik sa official (Dec 11) matapos ma-0 ang lahat; 157 tests pasado.
- Phase 3 done (Dec 11): `engine/test/cardEffects.test.ts` = 1 test bawat card (132, may coverage check na bumabagsak kapag may card na walang test). Fixes: Snail Hide = round-long crit immunity (`critImmune`), "shielded" sa hit effects = shield bago tumama.
- Kulang pa: eyes/ears part catalog; item cards.

- Phase 4 done (Dec 11): `engine/src/ai.ts` — sample plans + simulate round on a clone; easy = random, normal 40, hard 160 candidates. Normal ~76%, hard ~80% vs random. Note: AI samples the player's real hand when guessing replies.
- Phase 5-6 done (Dec 11): Phaser client `client/src/`: `battleScene.ts` (board, hand, planning timer 45s, event playback, 1x/2x, sound toggle), `critterArt.ts` (procedural critters per class/part), `cardView.ts`, `menu.ts` (team builder, localStorage, no-scroll grid), `sfx.ts` (WebAudio). Played in real Chrome via playwright: no console errors.
- Phase 7 (Dec 11): `npm run balance -- N` (pure-class AI vs AI): win% 42-51%, matchups follow the class triangle. Walang binago sa numbers.

- Dec 11 round 2 ("go" sa list): self-playtest sa Chrome (3 buong laro OK). Fixes: `[hidden]` natatalo ng `#menu {display:grid}` (menu nasa ibabaw ng laro); playback na-stuck sa draw event (plan hindi na-clear pagkatapos ng resolve). Eyes/ears may pangalan na (`data/statParts.json`, stats + itsura lang, walang family para pareho sa Classic). Item cards: SKIPPED (wala sa Classic). AI: hindi na sumisilip sa hand (hula mula sa hand+deck ng kalaban); normal 80%, hard 85% vs random; hard vs normal ~54%. 2-round lookahead code nandiyan pero naka-off (`lookahead: 0`, hindi nakatulong). Mobile: "turn your phone" overlay sa portrait, canvas refit sa show/rotate, Full screen button.
- Test hooks: `window.__game`; BattleScene `b`, `planning`, `current` (event na ina-animate). Playtest script: scratchpad fullgame.cjs (playwright-core, vite preview :4317).

- Dec 11 UI round ("super improve ui", "gayahin ang card explorer"): parchment/brown menu na may top nav (Team, Card Explorer, Battle!). `client/src/cardArt.ts` = card face sa canvas (gem sa taas, orange attack at green shield hexagon sa kaliwa, name ribbon, dark effect box), ginagamit ng explorer, team page at battle (texture). `menu.ts`: Team page (critter preview, stats, 4 cards 2x2 na may hover zoom; click card = explorer pick mode) at Card Explorer (search + Class/Body Part/Energy Cost/Action Type filters). Battle: meadow arena, nameplates, HP+shield bar, status chips, energy orbs, timer bar, AI panel, played card pop-up, hand hover zoom.
- **Personal-only art:** `client/public/localArt/cards/<cardId>.png` = official Classic card images (classic.axieinfinity.com/art/cards/<officialId>.png), dinownload sa request ni Angel ("ako lang naman gagamit"). Kapag nandiyan ang file, ito ang art ng card (sariling name/text/numbers ang nakapatong); kapag wala, procedural art. HUWAG i-publish o i-share ang build na may folder na ito (kasama sa `dist/` kapag nag-build). Naka-ignore sa `.gitignore`.

- Dec 11 battle restyle (screenshot ng Classic battle): beach/ruins arena (original drawing), turn-order strip sa taas (blue = sa iyo, pink = kalaban; preview habang nagpaplano, totoong order habang naglalaban; `sortByTurn` sa engine), HP plate na may class icon + shield badge, hand na naka-grupo bawat Critter na may portrait + order number, energy orb (left/10) sa kaliwang ibaba, discard at deck count, gear menu (speed, sound, full screen, quit). Movement: melee = talon papunta sa harap ng target at balik, ranged = projectile na may particle trail, impact sparks, knockback, damage numbers na pumi-pop, shield shatter, heal particles, death puff, Last Stand aura, zoom punch sa crit. Played cards lumilitaw sa ibabaw ng bawat Critter bago maglaban.

- Dec 11 per-card animations ("every card may specific animation", go 1 2 3 4): bawat isa sa 132 cards may sariling recipe sa `client/src/fx/cardFx.ts` (windup → melee move o ranged shot → impacts), dinisenyo mula sa itsura ng card art pero sariling drawing. Engine: `fx/kit.ts` (FxKit: windups, 12 moves, 9 projectile paths, ~70 impacts, status overlays bawat status id, rex shockwave sa crit/explode/quake), `fx/shapes.ts` (generated projectile textures: heart arrow, carrot, slipper, atbp.). Assets: Kenney CC0 particles `client/public/fx/particles/` (31, naka-crop sa content), Kenney CC0 sounds `client/public/sfx/` (33 .ogg, `sfx.ts` play() na may synth fallback), `phaser3-rex-plugins` shockwave (registered sa `main.ts`). Tingnan `CREDITS.md`. Card Explorer: "▶ Animation" button → `fx/preview.ts` (Prev/Next/Replay/Crit/1x-2x, arrow keys). Na-test sa Chrome: lahat ng 132 sa preview walang error/stuck; buong laban sa 1x at 2x OK. Playtest scripts: scratchpad `pw/fxall.cjs`, `pw/battle.cjs`.

- Dec 11 visual overhaul ("ultra realistic", then reference screenshot ng Classic battle: "ganto gusto kong design, lighting"; "tanggalin mo rin yung camera movement"): style/lighting lang ang ginaya, original drawing pa rin.
  - Critters: `critterArt.ts` → painted sprites. Bawat layer (tail, feet, back, ears, body, horn, mouth, eyes) ay vector drawing na binake ng `paint.ts` (height map mula sa blurred alpha → matte soft shading, light rim, grain, drop shadow + normal map). May pivot bawat part; `idle()` = breathing, ears/back/horn na sumusunod nang late, tail wag, blinking. `CritterArt` may `parts`/`imgs`. Menu preview gumagamit din ng painted; card art (`paintCritter`) vector pa rin.
  - Arena: `arena.ts` (turquoise sky + clouds na gumagalaw, hazy ruins, dunes na may damo at props, bitak-bitak na stone platform na may front lip, blurred foreground ruins, dust/light spots, floor decals). Walang camera movement at walang parallax.
  - `lighting.ts` (Light2D: ilaw ng projectile, impact flash; critters + floor may normal map), `post.ts` (pang-saglit lang: crit bloom, Blood Moon red, Last Stand vignette; ang tuloy-tuloy na postFX ay nagpapakupas ng kulay kaya inalis), `stage.ts` (hit-stop/slow-mo + hiwalay na UI camera ayon sa depth: world <900 at 1400–1599).
  - Battle: white→red hit flash, squash/stretch (`FxKit.squash`), tiered damage numbers (`dmgNum`), ghost HP bar, kill slow-mo + soul wisp, status icons (`statusIcons.ts`), liquid energy orb, banner sweep, 3D tilt + sheen sa hovered card (Phaser Plane, WebGL), card flip-in sa critter. Gear menu: Music, Effects High/Low (`quality.ts`, next battle).
  - Audio (`sfx.ts`): buses + compressor, ducking, stereo pan (`panOf`), class layer sa hit, generated wind at battle music.
  - Na-test sa Chrome: buong laban sa 2x (high) at 1x (low), walang errors. Hindi pa nasubok: drag-to-play (hindi ginawa, click pa rin).
- Dec 11 team builder: pagpili ng Body class = lahat ng parts (4 cards, eyes, ears) magiging class na iyon (`dominant` sa menu.ts; kept ang tugma na). Random team at unang team = pure class + auto position (plant/reptile sa harap, aquatic/bird sa likod). Formation board (3x3, kanan = harap) sa header ng Team page: click Critter tapos spot, swap kapag may laman; "Auto position" button.

## Next step

Hintayin ang playtest feedback ni Angel.

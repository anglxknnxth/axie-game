# Axie Classic–style Card Battler — Design Reference

Reference para sa original game natin na ang gameplay ay kagaya ng Axie Infinity: Classic (v2).
**Gagayahin:** mechanics, formulas, flow. **Hindi gagayahin:** Axie art, characters, animations, names, logo — sariling creatures at visuals ang gagawin natin.

Card data: `../data/cards.json` (131 cards, may cost / attack / shield / effect / class).

---

## 1. Team & Deck

- 3 creatures per team, placed on a grid (front / mid / back; top / middle / bottom lanes).
- Bawat creature: 6 body parts (eyes, ears, horn, mouth, back, tail). **Horn, mouth, back, tail** ang nagbibigay ng card. Eyes/ears = stats lang.
- Bawat card ×2 sa deck → 8 cards per creature → **24-card deck**.
- Kapag naubos ang deck, i-reshuffle ang discard pile.

## 2. Classes

Regular: Aquatic, Beast, Bird, Bug, Plant, Reptile. Secret (walang sariling cards): Dawn, Dusk, Mech.

| Group | Classes | Strong vs |
|---|---|---|
| A | Reptile, Plant, Dusk | B |
| B | Aquatic, Bird, Dawn | C |
| C | Beast, Bug, Mech | A |

- Advantage: **×1.15** damage. Disadvantage: **×0.85**.
- Advantage/disadvantage ay base sa **card class vs defender body class**.
- Same-class bonus: card class = body class → **+10%** attack & shield. Secret classes: **+7.5%** sa cards ng dalawang parent classes nila (Dusk: Reptile/Aquatic, Dawn: Plant/Bird, Mech: Beast/Bug).
- Multiplicative ang bonuses (hal. ×1.10 × ×1.15).

## 3. Stats (HP, Speed, Skill, Morale)

Base stats by body class (total 140):

| Class | HP | Speed | Skill | Morale |
|---|---|---|---|---|
| Aquatic | 39 | 39 | 35 | 27 |
| Beast | 31 | 35 | 31 | 43 |
| Bird | 27 | 43 | 35 | 35 |
| Bug | 35 | 31 | 35 | 39 |
| Plant | 43 | 31 | 31 | 35 |
| Reptile | 39 | 35 | 31 | 35 |
| Dawn | 35 | 39 | 39 | 27 |
| Dusk | 43 | 39 | 27 | 31 |
| Mech | 31 | 39 | 43 | 27 |

Per body part (lahat ng 6 parts) dagdag:

| Part class | Bonus |
|---|---|
| Aquatic | +3 Speed, +1 HP |
| Beast | +3 Morale, +1 Speed |
| Bird | +3 Speed, +1 Morale |
| Bug | +3 Morale, +1 HP |
| Plant | +3 HP, +1 Morale |
| Reptile | +3 HP, +1 Speed |

> Ayon sa ilang guides, ang **parts bonus ay kasama na** sa listed base stats para sa pure creatures — piliin natin ang isang interpretation: `final = base + Σ partBonus − (6 × own-class partBonus)` o simpleng `base + Σ partBonus`. **Desisyon natin.**

- **Battle HP** (community formula, i-verify/tune): `maxHP = 150 + HP × 6`.
- **Speed** → turn order.
- **Skill** → combo damage bonus.
- **Morale** → crit chance, Last Stand chance & duration.

## 4. Round Flow

1. Round start: **+2 energy** (start of match: **3 energy**), draw **3 cards** (start of match: **6 cards**). Natitirang energy at cards ay dala sa susunod na round. (Max energy: 10 — common rule, i-confirm/tune.)
2. **Planning phase:** sabay pumipili ang dalawang player ng cards per creature (may timer).
3. **Resolution phase:** lahat ng creatures (dalawang team) ay kikilos ayon sa **Speed (desc)**. Tie-breakers sa order: higher Speed → lower current HP → higher Skill → higher Morale → lower creature ID.
4. Bawat creature: ilalapat muna ang lahat ng **shield** ng cards nito sa simula ng round, tapos aatake gamit ang cards niya nang sunod-sunod.
5. End of round: tick down ng buffs/debuffs, Last Stand ticks, Blood Moon check.

## 5. Damage Calculation (order)

```
dmg = card.attack
dmg *= 1.10           if card.class == attacker.bodyClass   (0.075 for secret-class rules)
dmg *= 1.15 / 0.85    class advantage vs defender.bodyClass
dmg *= comboBonus     if attacker plays ≥2 cards this round
dmg *= cardEffectMult (e.g. 120%, 130%, 150%)
dmg *= 1.2 / 0.8      Attack+ / Attack- buffs
dmg *= 2              on critical strike
```
- **Combo bonus** (official formula): `1 + (Skill × 0.55 − 12.25) / 100 × 0.985`.
- **Shield** absorbs damage first; overflow goes to HP. `Fragile` = shield takes 200%. `Sleep` = next attack ignores shield.
- **Combo** = 2+ cards sa isang creature sa isang round. **Chain** = 2+ cards ng *parehong class* na nilaro ng *magkaibang* creatures sa team sa parehong round.

## 6. Targeting

- Default: **closest enemy**, tapos yung nasa same lane. Kung nasa gitnang lane at may enemy sa taas at baba, taas muna.
- Overrides: cards (Dark Swoop, Sneaky Raid, Seed Bullet…), `Aroma` (dito napupunta lahat ng atake), `Stench` (iniiwasan kung may ibang kasama).
- Melee vs Ranged: kailangang i-tag ang bawat card (wala pa sa `cards.json`) — gamit sa Bulkwark, Tiny Catapult, Leek Leak, Numbing Lecretion.

## 7. Critical Strike

- ×2 damage. Base chance mababa, tataas habang tumataas ang Morale. Suggested formula (tune): `critChance = morale / 457`.
- `Lethal` = guaranteed crit sa susunod na tamang tama. `Jinx` = hindi maka-crit. `Shelter` = hindi matatamaan ng crit.

## 8. Last Stand

- Kapag mamamatay ang creature, may chance na pumasok sa **Last Stand** imbes na mamatay agad (mas mataas na Morale = mas malaking chance at mas maraming ticks).
- Ang paglaro ng card = −1 tick; ang matamaan = −2 ticks. Pag 0 ticks → patay.
- `Chill` = hindi makakapasok sa Last Stand. Hero's Bane = tatapusin ang Last Stand.
- Suggested ticks formula (tune): `ticks = floor(morale / 10)` habang ang HP overflow ay ≤ morale-based threshold.

## 9. Status Effects

**Buffs**

| Name | Effect |
|---|---|
| Attack+ | +20% sa susunod na atake |
| Morale+ | +20% Morale sa susunod na round |
| Speed+ | +20% Speed sa susunod na round |

**Debuffs**

| Name | Effect |
|---|---|
| Attack- | −20% sa susunod na atake |
| Morale- | −20% Morale sa susunod na round |
| Speed- | −20% Speed sa susunod na round |
| Aroma | Dito napupunta ang targeting hanggang sa susunod na round |
| Stench | Iiwasan ng targeting kung may ibang kakampi |
| Chill | Hindi makakapasok sa Last Stand |
| Fear | Mamimiss ang susunod na atake |
| Stun | Mamimiss ang susunod na atake, at ang susunod na tama sa kanya ay lalampas sa shield (1 stack, kung alin ang mauna) |
| Fragile | Doble ang damage sa shield sa susunod na tama |
| Jinx | Hindi maka-crit |
| Lethal | Ang susunod na tama ay guaranteed crit |
| Sleep | Ang susunod na tama ay lalampas sa shield |
| Poison | −2 HP bawat action, stackable (×stacks) hanggang matanggal |

**Disables** (hindi natatanggal ng cleanse): disable horn / mouth / melee / ranged cards next round.

## 10. Blood Moon (anti-stall)

- Simula **round 10**, sa dulo ng bawat round, lahat ng creatures ay −50 HP (o bersyon na tumataas bawat round). Hindi pwedeng mag-Last Stand dahil dito (desisyon natin).

## 11. Win Condition

- Talo ang team na maubos lahat ng 3 creatures.

---

## Suggested Tech Stack (para sa VS Code session)

- **Engine:** Phaser 3 + TypeScript (web, mabilis i-prototype) — o Godot kung gusto ng desktop/mobile.
- **Animations:** skeletal 2D (Spine o DragonBones) o sprite sheets: idle, attack-melee, attack-ranged, hit, shield-up, last-stand, death.
- **Architecture:** hiwalay ang **pure battle engine** (deterministic, may seeded RNG, unit-testable) at ang **renderer/animation layer** na nagpe-play ng event log galing sa engine.
- **Card effects:** data-driven — bawat card ay may `triggers` + `conditions` + `actions` sa JSON, para hindi hard-coded ang 131 effects.

## Open Questions (pag-usapan natin bago mag-code)

1. Web (Phaser) o Godot?
2. PvE vs AI muna, o local/online PvP?
3. Sariling pangalan ng game, creatures, at cards.
4. Art style ng creatures (chibi blob, pixel, etc.).

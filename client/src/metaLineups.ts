// Built-in "meta" lineups, found by AI vs AI battles (engine/scripts/meta.ts, Dec 11 run: 10 generations x 24 teams).
// Added to the player's Saved lineups once (menu.ts withMeta). Re-run the script and paste new teams here to refresh.
import type { TeamDef } from "@game/engine";

export const META_LINEUPS: { name: string; note: string; critters: TeamDef["critters"] }[] = [
  {
    "name": "Aroma Bait",
    "note": "Beast in the back pulls every hit with Aroma (Candy Charge) while Aquatic hits hard and Plant gives the team Attack+. AI test: won 78% vs random teams, 64% vs other top teams.",
    "critters": [
      {
        "name": "Bait",
        "bodyClass": "beast",
        "eyes": {
          "class": "beast",
          "name": "Ember Eyes"
        },
        "ears": {
          "class": "beast",
          "name": "Pointy Ears"
        },
        "row": 0,
        "col": 2,
        "cards": {
          "horn": "candyCharge",
          "mouth": "shellCracker",
          "back": "lumberjackSwing",
          "tail": "moonsip"
        }
      },
      {
        "name": "Splash",
        "bodyClass": "aquatic",
        "eyes": {
          "class": "bird",
          "name": "Bright Eyes"
        },
        "ears": {
          "class": "aquatic",
          "name": "Fin Ears"
        },
        "row": 2,
        "col": 0,
        "cards": {
          "horn": "splinterStab",
          "mouth": "gulp",
          "back": "finDart",
          "tail": "salmonRun"
        }
      },
      {
        "name": "Sprout",
        "bodyClass": "plant",
        "eyes": {
          "class": "reptile",
          "name": "Slit Eyes"
        },
        "ears": {
          "class": "reptile",
          "name": "Frill Ears"
        },
        "row": 1,
        "col": 0,
        "cards": {
          "horn": "dawnCrow",
          "mouth": "grinBite",
          "back": "slickGuard",
          "tail": "rootMallet"
        }
      }
    ]
  },
  {
    "name": "Bird Backline",
    "note": "Bird hits from the back and Chills, Plant tanks in front and cleanses itself, a Beast-carded Aquatic adds burst. AI test: won 84% vs random teams, 59% vs other top teams.",
    "critters": [
      {
        "name": "Skyline",
        "bodyClass": "bird",
        "eyes": {
          "class": "bird",
          "name": "Bright Eyes"
        },
        "ears": {
          "class": "bird",
          "name": "Feather Tufts"
        },
        "row": 1,
        "col": 2,
        "cards": {
          "horn": "plumeLunge",
          "mouth": "bugCatcher",
          "back": "flurryPeck",
          "tail": "chillGust"
        }
      },
      {
        "name": "Thorny",
        "bodyClass": "plant",
        "eyes": {
          "class": "plant",
          "name": "Seed Eyes"
        },
        "ears": {
          "class": "reptile",
          "name": "Frill Ears"
        },
        "row": 0,
        "col": 0,
        "cards": {
          "horn": "thornSnare",
          "mouth": "sapBite",
          "back": "morningDew",
          "tail": "pepperPop"
        }
      },
      {
        "name": "Fang Fish",
        "bodyClass": "aquatic",
        "eyes": {
          "class": "beast",
          "name": "Ember Eyes"
        },
        "ears": {
          "class": "beast",
          "name": "Pointy Ears"
        },
        "row": 0,
        "col": 2,
        "cards": {
          "horn": "twinFangSlash",
          "mouth": "truceNote",
          "back": "rocketPounce",
          "tail": "grubBurst"
        }
      }
    ]
  },
  {
    "name": "Ambush Squad",
    "note": "Aroma Beast in the middle, Reptile Ambush up front, Aquatic speed from the bottom. AI test: won 78% vs random teams, 59% vs other top teams.",
    "critters": [
      {
        "name": "Bait",
        "bodyClass": "beast",
        "eyes": {
          "class": "beast",
          "name": "Ember Eyes"
        },
        "ears": {
          "class": "beast",
          "name": "Pointy Ears"
        },
        "row": 1,
        "col": 1,
        "cards": {
          "horn": "candyCharge",
          "mouth": "shellCracker",
          "back": "pompomToss",
          "tail": "moonsip"
        }
      },
      {
        "name": "Splash",
        "bodyClass": "aquatic",
        "eyes": {
          "class": "bird",
          "name": "Bright Eyes"
        },
        "ears": {
          "class": "aquatic",
          "name": "Fin Ears"
        },
        "row": 2,
        "col": 0,
        "cards": {
          "horn": "splinterStab",
          "mouth": "gulp",
          "back": "sunkenWreck",
          "tail": "salmonRun"
        }
      },
      {
        "name": "Snapper",
        "bodyClass": "reptile",
        "eyes": {
          "class": "reptile",
          "name": "Slit Eyes"
        },
        "ears": {
          "class": "reptile",
          "name": "Frill Ears"
        },
        "row": 0,
        "col": 0,
        "cards": {
          "horn": "ambush",
          "mouth": "grinBite",
          "back": "rocketPounce",
          "tail": "nerveVenom"
        }
      }
    ]
  },
  {
    "name": "Fish Front",
    "note": "Aquatic and Reptile hold the front (Grub Ambush, Sunken Wreck), Aroma Beast in the middle draws the hits. AI test: won 84% vs random teams, 45% vs other top teams.",
    "critters": [
      {
        "name": "Bait",
        "bodyClass": "beast",
        "eyes": {
          "class": "beast",
          "name": "Ember Eyes"
        },
        "ears": {
          "class": "beast",
          "name": "Pointy Ears"
        },
        "row": 1,
        "col": 1,
        "cards": {
          "horn": "candyCharge",
          "mouth": "shellCracker",
          "back": "lumberjackSwing",
          "tail": "moonsip"
        }
      },
      {
        "name": "Front Fish",
        "bodyClass": "aquatic",
        "eyes": {
          "class": "bird",
          "name": "Bright Eyes"
        },
        "ears": {
          "class": "aquatic",
          "name": "Fin Ears"
        },
        "row": 0,
        "col": 0,
        "cards": {
          "horn": "grubAmbush",
          "mouth": "gulp",
          "back": "sunkenWreck",
          "tail": "sideSlap"
        }
      },
      {
        "name": "Snapper",
        "bodyClass": "reptile",
        "eyes": {
          "class": "reptile",
          "name": "Slit Eyes"
        },
        "ears": {
          "class": "reptile",
          "name": "Frill Ears"
        },
        "row": 1,
        "col": 0,
        "cards": {
          "horn": "ambush",
          "mouth": "grinBite",
          "back": "slickGuard",
          "tail": "nerveVenom"
        }
      }
    ]
  },
  {
    "name": "Doom Bait",
    "note": "Aroma Beast with Doom Brand, Reptile Ambush punishes faster enemies, Aquatic tanks in front. AI test: won 88% vs random teams, 41% vs other top teams.",
    "critters": [
      {
        "name": "Doomer",
        "bodyClass": "beast",
        "eyes": {
          "class": "beast",
          "name": "Ember Eyes"
        },
        "ears": {
          "class": "beast",
          "name": "Pointy Ears"
        },
        "row": 2,
        "col": 1,
        "cards": {
          "horn": "candyCharge",
          "mouth": "doomBrand",
          "back": "lumberjackSwing",
          "tail": "moonsip"
        }
      },
      {
        "name": "Front Fish",
        "bodyClass": "aquatic",
        "eyes": {
          "class": "bird",
          "name": "Bright Eyes"
        },
        "ears": {
          "class": "aquatic",
          "name": "Fin Ears"
        },
        "row": 0,
        "col": 0,
        "cards": {
          "horn": "grubAmbush",
          "mouth": "gulp",
          "back": "sunkenWreck",
          "tail": "sideSlap"
        }
      },
      {
        "name": "Snapper",
        "bodyClass": "reptile",
        "eyes": {
          "class": "reptile",
          "name": "Slit Eyes"
        },
        "ears": {
          "class": "reptile",
          "name": "Frill Ears"
        },
        "row": 1,
        "col": 0,
        "cards": {
          "horn": "ambush",
          "mouth": "grinBite",
          "back": "slickGuard",
          "tail": "nerveVenom"
        }
      }
    ]
  },
  {
    "name": "Poison Thieves",
    "note": "Made by request, not from the AI search. Poison on hits (Spore Puff, Venom Spray, Barb Strike) while Vegetal Bite and Night Steal steal energy, Piercing Sound destroys it and Kotaro Bite gains it. Plant tanks in front, Reptile poisons from the middle, Beast drains from the back.",
    "critters": [
      {
        "name": "Spore Wall",
        "bodyClass": "plant",
        "eyes": { "class": "plant", "name": "Seed Eyes" },
        "ears": { "class": "plant", "name": "Leaf Ears" },
        "row": 1,
        "col": 0,
        "cards": {
          "horn": "splinterStab",
          "mouth": "greensSnatch",
          "back": "waterStore",
          "tail": "sporePuff"
        }
      },
      {
        "name": "Venom",
        "bodyClass": "reptile",
        "eyes": { "class": "reptile", "name": "Slit Eyes" },
        "ears": { "class": "reptile", "name": "Frill Ears" },
        "row": 0,
        "col": 1,
        "cards": {
          "horn": "pebbleSling",
          "mouth": "snapBite",
          "back": "barbJab",
          "tail": "toxicSpit"
        }
      },
      {
        "name": "Thief",
        "bodyClass": "beast",
        "eyes": { "class": "beast", "name": "Hunter Eyes" },
        "ears": { "class": "beast", "name": "Torn Ear" },
        "row": 2,
        "col": 2,
        "cards": {
          "horn": "twinFangSlash",
          "mouth": "shrillYip",
          "back": "paybackShot",
          "tail": "midnightPinch"
        }
      }
    ]
  }
];

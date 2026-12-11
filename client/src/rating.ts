// MMR progress vs the AI (Elo), kept in this browser.
import type { Difficulty } from "@game/engine";

const KEY = "critterra.rating";
const START = 1000;
const K = 32;
/** The AI's rating per difficulty: beating a harder AI gives more points. */
const AI_MMR: Record<Difficulty, number> = { easy: 800, normal: 1100, hard: 1400 };

export type Rating = { mmr: number; best: number; wins: number; losses: number; draws: number };
export type Outcome = "win" | "loss" | "draw";

const TIERS: { name: string; min: number; color: string }[] = [
  { name: "Master", min: 1800, color: "#ff5ad1" },
  { name: "Diamond", min: 1600, color: "#5ad6ff" },
  { name: "Platinum", min: 1400, color: "#7fe0c4" },
  { name: "Gold", min: 1200, color: "#ffcf4a" },
  { name: "Silver", min: 1000, color: "#d7dde6" },
  { name: "Bronze", min: 0, color: "#d08a4e" },
];

export function loadRating(): Rating {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? "") as Rating;
    if (typeof r.mmr === "number") return r;
  } catch { /* first game */ }
  return { mmr: START, best: START, wins: 0, losses: 0, draws: 0 };
}

export const tierOf = (mmr: number) => TIERS.find((t) => mmr >= t.min)!;

/** Records one finished battle and returns the new rating and the change. */
export function recordResult(outcome: Outcome, difficulty: Difficulty): { rating: Rating; delta: number } {
  const r = loadRating();
  const expected = 1 / (1 + 10 ** ((AI_MMR[difficulty] - r.mmr) / 400));
  const score = outcome === "win" ? 1 : outcome === "draw" ? 0.5 : 0;
  const delta = Math.round(K * (score - expected));
  const mmr = Math.max(0, r.mmr + delta);
  const next: Rating = {
    mmr, best: Math.max(r.best, mmr),
    wins: r.wins + (outcome === "win" ? 1 : 0), losses: r.losses + (outcome === "loss" ? 1 : 0), draws: r.draws + (outcome === "draw" ? 1 : 0),
  };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return { rating: next, delta };
}

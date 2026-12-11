// Personal cheats (gear menu in battle). Saved in localStorage.
const ALL_CARDS = "critterra.cheat.allCards";

/** "All my cards": every card of your team is in your hand each round. */
export const allCardsOn = () => localStorage.getItem(ALL_CARDS) === "1";
export function setAllCards(on: boolean) { localStorage.setItem(ALL_CARDS, on ? "1" : "0"); }

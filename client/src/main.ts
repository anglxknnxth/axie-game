import Phaser from "phaser";
import ShockwavePipelinePlugin from "phaser3-rex-plugins/plugins/shockwavepipeline-plugin.js";
import { BattleScene, type BattleInit } from "./battleScene";
import { FxPreviewScene } from "./fx/preview";
import { randomNamedTeam, showMenu } from "./menu";
import { cardSheen } from "./menuFx";
import { sfx } from "./sfx";
import "./styles.css";

const menu = document.getElementById("menu")!;
const gameEl = document.getElementById("game")!;

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: gameEl,
  backgroundColor: "#1b1530",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 1280, height: 720 },
  scene: [],
  plugins: { global: [{ key: "rexShockwavePipeline", plugin: ShockwavePipelinePlugin, start: true }] },
});
game.scene.add("battle", BattleScene, false);
game.scene.add("fxPreview", FxPreviewScene, false);
(window as unknown as { __game: Phaser.Game }).__game = game; // test hook (playwright)

// Re-fit after rotating a phone or resizing the window
const refit = () => setTimeout(() => game.scale.refresh(), 150);
window.addEventListener("resize", refit);
window.addEventListener("orientationchange", refit);

// menu buttons: a soft tick on hover, a click on press
menu.addEventListener("pointerover", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (b && !b.contains(e.relatedTarget as Node | null)) sfx.hover();
});
menu.addEventListener("pointerdown", (e) => { if ((e.target as HTMLElement).closest("button")) sfx.click(); });

cardSheen(menu);

function toMenu() {
  game.scene.stop("battle");
  game.scene.stop("fxPreview");
  gameEl.hidden = true;
  menu.hidden = false;
  document.body.classList.remove("inBattle");
  showMenu(menu, (team, foe, difficulty) => {
    menu.hidden = true;
    gameEl.hidden = false;
    document.body.classList.add("inBattle");
    game.scale.refresh(); // the canvas was sized while hidden
    const init: BattleInit = { team, foe, difficulty, seed: Date.now() % 1_000_000, onExit: toMenu, newFoe: () => randomNamedTeam("AI", Date.now()) };
    game.scene.start("battle", init);
    requestAnimationFrame(() => game.scale.refresh());
    refit();
  }, (list, index) => {
    menu.hidden = true;
    gameEl.hidden = false;
    document.body.classList.add("inBattle");
    game.scale.refresh();
    game.scene.start("fxPreview", { list, index, onExit: toMenu });
    requestAnimationFrame(() => game.scale.refresh());
    refit();
  });
}

toMenu();

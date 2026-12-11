// Status effect icons ("st:<id>" textures): a glossy colored disc with a white glyph. Drawn once on canvas.
import Phaser from "phaser";
import type { StatusId } from "@game/engine";

const SIZE = 44; // texture px (shown at ~22 px)

type Kind = "good" | "bad" | "poison" | "control" | "mark";
const KIND: Record<StatusId, Kind> = {
  attackUp: "good", moraleUp: "good", speedUp: "good",
  attackDown: "bad", moraleDown: "bad", speedDown: "bad",
  aroma: "mark", stench: "mark", chill: "bad", fear: "control", stun: "control", fragile: "mark",
  jinx: "mark", lethal: "mark", sleep: "control", poison: "poison", healBlock: "mark",
};
const BG: Record<Kind, [string, string, string]> = {
  good: ["#7dffa0", "#22a85a", "#0c4a26"],
  bad: ["#ff9a8a", "#d8392b", "#5a1010"],
  poison: ["#e0a8ff", "#8e3fc9", "#3a1060"],
  control: ["#ffe28a", "#e89a1a", "#5a3500"],
  mark: ["#c8b8ff", "#5b4ab8", "#1e1450"],
};

export const statusKind = (id: StatusId) => KIND[id];

function glyph(c: CanvasRenderingContext2D, id: StatusId) {
  c.fillStyle = "#fff"; c.strokeStyle = "#fff"; c.lineWidth = 3; c.lineCap = "round"; c.lineJoin = "round";
  const arrow = (up: boolean) => { // small corner arrow
    c.save(); c.translate(29, up ? 14 : 30); c.beginPath();
    if (up) { c.moveTo(-5, 3); c.lineTo(0, -3); c.lineTo(5, 3); } else { c.moveTo(-5, -3); c.lineTo(0, 3); c.lineTo(5, -3); }
    c.lineWidth = 2.6; c.stroke(); c.restore();
  };
  const star = (x: number, y: number, r: number) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  };
  switch (id) {
    case "attackUp": case "attackDown": // sword
      c.beginPath(); c.moveTo(12, 31); c.lineTo(26, 17); c.stroke();
      c.beginPath(); c.moveTo(26, 17); c.lineTo(29, 13); c.lineTo(25, 15); c.fill();
      c.beginPath(); c.moveTo(11, 23); c.lineTo(19, 31); c.stroke();
      arrow(id === "attackUp"); break;
    case "moraleUp": case "moraleDown": star(19, 23, 9); arrow(id === "moraleUp"); break;
    case "speedUp": case "speedDown":
      for (const dx of [0, 8]) { c.beginPath(); c.moveTo(11 + dx, 15); c.lineTo(18 + dx, 22); c.lineTo(11 + dx, 29); c.stroke(); }
      arrow(id === "speedUp"); break;
    case "aroma":
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; c.beginPath(); c.arc(22 + Math.cos(a) * 6, 22 + Math.sin(a) * 6, 4.5, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = "#ffd84a"; c.beginPath(); c.arc(22, 22, 3.5, 0, Math.PI * 2); c.fill(); break;
    case "stench":
      for (const x of [14, 22, 30]) { c.beginPath(); c.moveTo(x, 31); c.bezierCurveTo(x - 5, 26, x + 5, 20, x, 13); c.lineWidth = 2.6; c.stroke(); }
      break;
    case "chill":
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; c.beginPath(); c.moveTo(22 - Math.cos(a) * 11, 22 - Math.sin(a) * 11); c.lineTo(22 + Math.cos(a) * 11, 22 + Math.sin(a) * 11); c.stroke(); }
      break;
    case "fear": // little ghost
      c.beginPath(); c.moveTo(13, 32); c.lineTo(13, 20); c.arc(22, 20, 9, Math.PI, 0); c.lineTo(31, 32);
      c.lineTo(28, 29); c.lineTo(25, 32); c.lineTo(22, 29); c.lineTo(19, 32); c.lineTo(16, 29); c.closePath(); c.fill();
      c.fillStyle = "#5a3500"; c.beginPath(); c.arc(19, 20, 2, 0, Math.PI * 2); c.arc(25, 20, 2, 0, Math.PI * 2); c.fill(); break;
    case "stun": star(22, 22, 11); break;
    case "fragile": // cracked shield
      c.beginPath(); c.moveTo(13, 13); c.lineTo(31, 13); c.lineTo(31, 22); c.quadraticCurveTo(31, 30, 22, 33); c.quadraticCurveTo(13, 30, 13, 22); c.closePath(); c.fill();
      c.strokeStyle = "#1e1450"; c.lineWidth = 2; c.beginPath(); c.moveTo(22, 13); c.lineTo(19, 20); c.lineTo(24, 24); c.lineTo(21, 32); c.stroke(); break;
    case "jinx": // eye
      c.beginPath(); c.moveTo(10, 22); c.quadraticCurveTo(22, 10, 34, 22); c.quadraticCurveTo(22, 34, 10, 22); c.fill();
      c.fillStyle = "#1e1450"; c.beginPath(); c.arc(22, 22, 4.5, 0, Math.PI * 2); c.fill(); break;
    case "lethal": // skull
      c.beginPath(); c.arc(22, 19, 9, 0, Math.PI * 2); c.fill(); c.fillRect(17, 25, 10, 7);
      c.fillStyle = "#1e1450"; c.beginPath(); c.arc(18.5, 19, 2.6, 0, Math.PI * 2); c.arc(25.5, 19, 2.6, 0, Math.PI * 2); c.fill();
      c.fillRect(20, 28, 1.6, 4); c.fillRect(23, 28, 1.6, 4); break;
    case "sleep":
      c.font = "bold 20px 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Z", 20, 24);
      c.font = "bold 12px 'Trebuchet MS', sans-serif"; c.fillText("z", 30, 14); break;
    case "poison": // drop
      c.beginPath(); c.moveTo(22, 10); c.bezierCurveTo(30, 20, 31, 24, 31, 26); c.arc(22, 26, 9, 0, Math.PI); c.bezierCurveTo(13, 24, 14, 20, 22, 10); c.fill();
      c.fillStyle = "rgba(142,63,201,0.8)"; c.beginPath(); c.arc(19, 27, 2.5, 0, Math.PI * 2); c.fill(); break;
    case "healBlock": // crossed-out plus
      c.fillRect(19, 12, 6, 20); c.fillRect(12, 19, 20, 6);
      c.strokeStyle = "#ff5a5a"; c.lineWidth = 3.5; c.beginPath(); c.moveTo(11, 33); c.lineTo(33, 11); c.stroke(); break;
  }
}

/** Creates every st:<id> texture once. */
export function makeStatusIcons(scene: Phaser.Scene) {
  for (const id of Object.keys(KIND) as StatusId[]) {
    const key = `st:${id}`;
    if (scene.textures.exists(key)) continue;
    const cv = document.createElement("canvas"); cv.width = SIZE; cv.height = SIZE;
    const c = cv.getContext("2d")!;
    const [hi, mid, lo] = BG[KIND[id]];
    // drop shadow + rim
    c.fillStyle = "rgba(0,0,0,0.35)"; c.beginPath(); c.arc(22, 24, 20, 0, Math.PI * 2); c.fill();
    c.fillStyle = lo; c.beginPath(); c.arc(22, 22, 20, 0, Math.PI * 2); c.fill();
    const g = c.createRadialGradient(16, 13, 2, 22, 22, 19);
    g.addColorStop(0, hi); g.addColorStop(0.6, mid); g.addColorStop(1, lo);
    c.fillStyle = g; c.beginPath(); c.arc(22, 22, 18, 0, Math.PI * 2); c.fill();
    glyph(c, id);
    // glass highlight
    const gl = c.createLinearGradient(0, 4, 0, 22);
    gl.addColorStop(0, "rgba(255,255,255,0.55)"); gl.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = gl; c.beginPath(); c.ellipse(22, 12, 13, 8, 0, 0, Math.PI * 2); c.fill();
    scene.textures.addCanvas(key, cv);
  }
}

/** One-line explanation of each status (hover info and battle log). */
export const STATUS_HELP: Record<StatusId, string> = {
  attackUp: "next attack +20% per stack",
  attackDown: "next attack -20% per stack",
  moraleUp: "+20% Morale per stack (crit and Last Stand)",
  moraleDown: "-20% Morale per stack (crit and Last Stand)",
  speedUp: "+20% Speed per stack (turn order)",
  speedDown: "-20% Speed per stack (turn order)",
  aroma: "every enemy attacks this Critter first",
  stench: "enemies skip this Critter while they can",
  chill: "cannot enter Last Stand",
  fear: "misses its next card (1 per stack)",
  stun: "misses its next card, or its next hit taken skips shield",
  fragile: "next hit taken does double damage to shield",
  jinx: "cannot land critical hits",
  lethal: "next hit taken is a sure crit",
  sleep: "next hit taken skips shield",
  poison: "loses 2 HP per stack after every card played",
  healBlock: "cannot be healed",
};

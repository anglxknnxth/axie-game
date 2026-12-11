// "High effects" setting: dynamic lights, post-processing, parallax and ambient particles.
// Off (or no WebGL) = the painted look without the GPU extras.
import Phaser from "phaser";

const KEY = "critterra.hiFx";

export const hiFxPref = () => localStorage.getItem(KEY) !== "0";
export function setHiFxPref(on: boolean) { localStorage.setItem(KEY, on ? "1" : "0"); }

/** True when the scene should use lights, postFX and the other GPU extras. */
export function hiFx(scene: Phaser.Scene) {
  return hiFxPref() && scene.game.renderer.type === Phaser.WEBGL;
}

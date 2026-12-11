// Foley: layered, synthesized sounds for every attack style, made to feel physical.
// Whooshes sweep in pitch and pan with the movement (a small doppler), footsteps follow a charge, projectiles whistle
// past, and each impact has a material (blade, bite, water, fire, ice, wood, magic...). Everything goes through the
// shared reverb so it sits in the same outdoor space. Samples from public/sfx are layered in where they help.
import type { Impact, Move, Shot, Trail, Windup } from "./fx/cardFx";
import { audioBus, duck, play, voice } from "./sfx";

type A = AudioContext;
const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/* ---------- building blocks ---------- */

const noiseCache = new Map<string, AudioBuffer>();
/** white / pink / brown noise, 2 s, cached */
function noise(a: A, kind: "white" | "pink" | "brown" = "white") {
  const key = `${kind}:${a.sampleRate}`;
  let b = noiseCache.get(key);
  if (b) return b;
  b = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const d = b.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") d[i] = w;
    else if (kind === "pink") { b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.02) * 3.2; }
    else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  }
  noiseCache.set(key, b);
  return b;
}

type Env = { t: number; dur: number; vol: number; attack?: number; curve?: "exp" | "lin" };
function envGain(a: A, e: Env) {
  const g = a.createGain(), at = e.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, e.t);
  g.gain.linearRampToValueAtTime(e.vol, e.t + at);
  if (e.curve === "lin") g.gain.linearRampToValueAtTime(0.0001, e.t + e.dur);
  else g.gain.exponentialRampToValueAtTime(0.0001, e.t + e.dur);
  return g;
}

/** Filtered noise burst; the filter frequency moves from f0 to f1 (and to f2 at the end, if given). */
function hiss(a: A, dest: AudioNode, o: Env & { kind?: "white" | "pink" | "brown"; type?: BiquadFilterType; f0: number; f1?: number; f2?: number; q?: number; rate?: number }) {
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = envGain(a, o);
  s.buffer = noise(a, o.kind); s.loop = true; s.playbackRate.value = o.rate ?? 1;
  f.type = o.type ?? "bandpass"; f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.f0, o.t);
  if (o.f1 !== undefined) {
    if (o.f2 !== undefined) { f.frequency.exponentialRampToValueAtTime(o.f1, o.t + o.dur * 0.55); f.frequency.exponentialRampToValueAtTime(o.f2, o.t + o.dur); }
    else f.frequency.exponentialRampToValueAtTime(o.f1, o.t + o.dur);
  }
  s.connect(f).connect(g).connect(dest);
  s.start(o.t, Math.random() * 1.5); s.stop(o.t + o.dur + 0.05);
  return f;
}

/** Oscillator with a pitch glide. */
function osc(a: A, dest: AudioNode, o: Env & { type?: OscillatorType; f0: number; f1?: number; vib?: number; vibRate?: number }) {
  const v = a.createOscillator(), g = envGain(a, o);
  v.type = o.type ?? "sine";
  v.frequency.setValueAtTime(o.f0, o.t);
  if (o.f1 !== undefined) v.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), o.t + o.dur);
  if (o.vib) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = o.vibRate ?? 6; lg.gain.value = o.vib; l.connect(lg).connect(v.frequency); l.start(o.t); l.stop(o.t + o.dur + 0.05); }
  v.connect(g).connect(dest);
  v.start(o.t); v.stop(o.t + o.dur + 0.05);
}

/** A voice whose pan glides from p0 to p1 over dur (movement across the board). */
function moving(a: A, p0: number, p1: number, t: number, dur: number, wet = 0.15): AudioNode {
  if (!a.createStereoPanner) return voice(a, p1, wet);
  const g = a.createGain(), p = a.createStereoPanner();
  p.pan.setValueAtTime(Math.max(-1, Math.min(1, p0)), t);
  p.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, p1)), t + dur);
  g.connect(p).connect(voice(a, 0, wet));
  return g;
}

/* ---------- sound atoms ---------- */

/** Air moving past: rises then falls in pitch (doppler-ish). heavy = bigger body. */
function whoosh(a: A, dest: AudioNode, t: number, dur: number, heavy = 0.5, bright = 1) {
  hiss(a, dest, { t, dur, vol: 0.22 + heavy * 0.18, attack: dur * 0.55, kind: "pink", f0: 260 * bright, f1: (1500 + heavy * 600) * bright, f2: 380 * bright, q: 1.4 });
  if (heavy > 0.6) hiss(a, dest, { t, dur, vol: 0.12, attack: dur * 0.5, kind: "brown", type: "lowpass", f0: 200, f1: 420, f2: 160, q: 0.7 });
}
const swish = (a: A, d: AudioNode, t: number) => hiss(a, d, { t, dur: 0.13, vol: 0.28, attack: 0.08, kind: "white", f0: 1800, f1: 6500, f2: 2500, q: 2.2 });
function thump(a: A, d: AudioNode, t: number, vol = 0.5, f = 110) {
  osc(a, d, { t, dur: 0.22, vol, f0: f * 1.6, f1: f * 0.4 });
  hiss(a, d, { t, dur: 0.07, vol: vol * 0.5, kind: "brown", type: "lowpass", f0: 900, f1: 200 });
}
function footsteps(a: A, d: AudioNode, t: number, n: number, every: number, soft = 1) {
  for (let i = 0; i < n; i++) {
    const at = t + i * every + rnd(-0.01, 0.01);
    hiss(a, d, { t: at, dur: 0.06, vol: 0.18 * soft, kind: "pink", type: "lowpass", f0: rnd(700, 1100), f1: 250, q: 0.8 });
    hiss(a, d, { t: at + 0.008, dur: 0.05, vol: 0.06 * soft, kind: "white", type: "highpass", f0: 3500 }); // sand grit
    osc(a, d, { t: at, dur: 0.07, vol: 0.12 * soft, f0: 95, f1: 55 });
  }
}
function crack(a: A, d: AudioNode, t: number, vol = 0.5) { // whip / snap
  hiss(a, d, { t, dur: 0.018, vol, kind: "white", type: "highpass", f0: 2500, attack: 0.001 });
  hiss(a, d, { t: t + 0.004, dur: 0.12, vol: vol * 0.5, kind: "white", f0: 3200, f1: 1800, q: 6, attack: 0.001 });
}
function crunch(a: A, d: AudioNode, t: number, n = 3, vol = 0.4) { // teeth, chitin, bones
  for (let i = 0; i < n; i++) hiss(a, d, { t: t + i * rnd(0.018, 0.03), dur: 0.035, vol: vol * rnd(0.6, 1), kind: "white", f0: rnd(1400, 2800), q: 3, attack: 0.001 });
  thump(a, d, t, vol * 0.6, 140);
}
function splash(a: A, d: AudioNode, t: number, size = 1) {
  hiss(a, d, { t, dur: 0.45 * size, vol: 0.35, attack: 0.01, kind: "white", f0: 2400, f1: 600, q: 0.9 });
  hiss(a, d, { t, dur: 0.25, vol: 0.25, kind: "brown", type: "lowpass", f0: 800, f1: 200 });
  for (let i = 0; i < 6 * size; i++) { const at = t + rnd(0.04, 0.45 * size), f = rnd(700, 1600); osc(a, d, { t: at, dur: 0.05, vol: 0.05, f0: f, f1: f * 1.8 }); } // droplets
}
function fire(a: A, d: AudioNode, t: number, dur = 0.5, vol = 0.35) {
  hiss(a, d, { t, dur, vol, attack: 0.03, kind: "brown", type: "lowpass", f0: 400, f1: 1400, f2: 300, q: 0.6 }); // roar
  hiss(a, d, { t, dur, vol: vol * 0.4, attack: 0.02, kind: "pink", f0: 1200, f1: 2600, f2: 900, q: 0.8 });
  for (let i = 0; i < 10; i++) hiss(a, d, { t: t + rnd(0, dur), dur: 0.006, vol: vol * rnd(0.4, 0.9), kind: "white", type: "highpass", f0: 4000, attack: 0.0005 }); // crackle
}
function boom(a: A, d: AudioNode, t: number, vol = 0.6) {
  osc(a, d, { t, dur: 0.9, vol, f0: 90, f1: 28 });
  hiss(a, d, { t, dur: 1.1, vol: vol * 0.8, attack: 0.005, kind: "brown", type: "lowpass", f0: 2200, f1: 140, q: 0.5 });
  hiss(a, d, { t, dur: 0.25, vol: vol * 0.45, kind: "white", f0: 3000, f1: 800, q: 0.6 });
  for (let i = 0; i < 8; i++) hiss(a, d, { t: t + rnd(0.08, 0.7), dur: 0.01, vol: 0.12, kind: "white", type: "highpass", f0: 3000 }); // debris
}
function ice(a: A, d: AudioNode, t: number) {
  play("glassLight", 0.3, rnd(1.1, 1.4));
  for (let i = 0; i < 5; i++) { const f = rnd(2200, 4800); osc(a, d, { t: t + i * rnd(0.02, 0.05), dur: rnd(0.15, 0.4), vol: 0.05, f0: f, f1: f * 0.98 }); }
  hiss(a, d, { t, dur: 0.12, vol: 0.2, kind: "white", type: "highpass", f0: 4000, attack: 0.001 });
}
function zap(a: A, d: AudioNode, t: number, dur = 0.3) {
  const v = a.createOscillator(), j = a.createOscillator(), jg = a.createGain(), g = envGain(a, { t, dur, vol: 0.09, attack: 0.002 });
  v.type = "sawtooth"; v.frequency.value = 110; j.type = "square"; j.frequency.value = 37; jg.gain.value = 60;
  j.connect(jg).connect(v.frequency); v.connect(g).connect(d);
  v.start(t); j.start(t); v.stop(t + dur + 0.05); j.stop(t + dur + 0.05);
  for (let i = 0; i < 12; i++) hiss(a, d, { t: t + rnd(0, dur), dur: 0.008, vol: 0.18, kind: "white", type: "highpass", f0: 5000, attack: 0.0005 });
}
function rustle(a: A, d: AudioNode, t: number, dur = 0.4, vol = 0.22) { // leaves, feathers, cloth
  for (let i = 0; i < Math.round(dur * 30); i++) hiss(a, d, { t: t + rnd(0, dur), dur: rnd(0.02, 0.06), vol: vol * rnd(0.3, 1), kind: "pink", f0: rnd(2500, 5000), q: 1.5 });
}
function rumble(a: A, d: AudioNode, t: number, dur = 0.7, vol = 0.45) {
  hiss(a, d, { t, dur, vol, attack: 0.05, kind: "brown", type: "lowpass", f0: 260, f1: 90, q: 0.7 });
  osc(a, d, { t, dur, vol: vol * 0.4, f0: 48, f1: 36 });
  for (let i = 0; i < 6; i++) thump(a, d, t + rnd(0, dur * 0.7), 0.12, rnd(70, 130)); // rocks
}
function chime(a: A, d: AudioNode, t: number, base = 880, n = 3, vol = 0.06) { // bell partials (inharmonic)
  const scale = [1, 1.122, 1.26, 1.5, 1.68];
  for (let i = 0; i < n; i++) {
    const f = base * scale[Math.floor(Math.random() * scale.length)]!, at = t + i * 0.07;
    for (const [m, v, dur] of [[1, 1, 0.9], [2.76, 0.4, 0.5], [5.4, 0.18, 0.25]] as const) osc(a, d, { t: at, dur, vol: vol * v, f0: f * m });
  }
}
function gas(a: A, d: AudioNode, t: number, dur = 0.6) { // poison / stink hiss with bubbles
  hiss(a, d, { t, dur, vol: 0.18, attack: dur * 0.3, kind: "white", type: "highpass", f0: 3000, f1: 5000 });
  for (let i = 0; i < 7; i++) { const at = t + rnd(0, dur), f = rnd(180, 420); osc(a, d, { t: at, dur: 0.08, vol: 0.08, f0: f, f1: f * 2.2 }); }
}
function dark(a: A, d: AudioNode, t: number, dur = 0.8) {
  osc(a, d, { t, dur, vol: 0.12, attack: dur * 0.4, f0: 55, f1: 49 });
  osc(a, d, { t, dur, vol: 0.08, attack: dur * 0.4, type: "triangle", f0: 58.3, f1: 52 });
  hiss(a, d, { t, dur, vol: 0.14, attack: dur * 0.7, kind: "pink", f0: 300, f1: 1800, q: 2 }); // reverse swell
}
function tear(a: A, d: AudioNode, t: number) {
  for (let i = 0; i < 14; i++) hiss(a, d, { t: t + i * 0.018 + rnd(0, 0.01), dur: 0.025, vol: 0.2, kind: "white", f0: rnd(2000, 4000), q: 2 });
}
function sticky(a: A, d: AudioNode, t: number) {
  osc(a, d, { t, dur: 0.25, vol: 0.12, type: "triangle", f0: 320, f1: 140 });
  hiss(a, d, { t, dur: 0.2, vol: 0.14, kind: "pink", f0: 900, f1: 300, q: 4 });
}
function howl(a: A, d: AudioNode, t: number) {
  for (const det of [1, 1.006]) {
    const v = a.createOscillator(), f = a.createBiquadFilter(), g = envGain(a, { t, dur: 1.1, vol: 0.08, attack: 0.15, curve: "lin" });
    v.type = "sawtooth";
    v.frequency.setValueAtTime(300 * det, t); v.frequency.linearRampToValueAtTime(540 * det, t + 0.35); v.frequency.linearRampToValueAtTime(380 * det, t + 1.1);
    const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 5.5; lg.gain.value = 9; l.connect(lg).connect(v.frequency);
    f.type = "bandpass"; f.frequency.value = 950; f.Q.value = 3;
    v.connect(f).connect(g).connect(d);
    v.start(t); l.start(t); v.stop(t + 1.2); l.stop(t + 1.2);
  }
}
function flaps(a: A, d: AudioNode, t: number, n = 3) {
  for (let i = 0; i < n; i++) hiss(a, d, { t: t + i * 0.085, dur: 0.07, vol: 0.28, attack: 0.012, kind: "pink", type: "lowpass", f0: 1400, f1: 400, q: 0.8 });
}
function swell(a: A, d: AudioNode, t: number, dur = 0.45, base = 523) { // gathering power
  hiss(a, d, { t, dur, vol: 0.14, attack: dur * 0.9, kind: "pink", f0: 400, f1: 3200, q: 3 });
  for (const m of [1, 1.5, 2]) osc(a, d, { t, dur, vol: 0.035, attack: dur * 0.8, f0: base * m, f1: base * m * 1.06 });
}
function creak(a: A, d: AudioNode, t: number) { // bow / spring tension
  play("creak", 0.3, rnd(1.1, 1.3));
  osc(a, d, { t, dur: 0.3, vol: 0.05, type: "sawtooth", f0: 160, f1: 260 });
}

/* ---------- public: called by the FxKit ---------- */

const now = (a: A, delay = 0) => a.currentTime + 0.005 + delay;

export const foley = {
  windup(kind: Windup | undefined, pan: number) {
    const ab = audioBus(); if (!ab || !kind) return;
    const { a } = ab, d = voice(a, pan, 0.2), t = now(a);
    switch (kind) {
      case "flap": flaps(a, d, t, 3); break;
      case "crouch": rustle(a, d, t, 0.15, 0.12); thump(a, d, t + 0.12, 0.18, 90); break;
      case "rear": whoosh(a, d, t, 0.25, 0.3, 0.8); break;
      case "glow": swell(a, d, t, 0.45); break;
      case "howl": howl(a, d, t); break;
      case "aim": creak(a, d, t); break;
      case "spin": whoosh(a, moving(a, pan - 0.3, pan + 0.3, t, 0.35, 0.2), t, 0.35, 0.4, 1.1); break;
      case "fade": hiss(a, d, { t, dur: 0.35, vol: 0.12, attack: 0.3, kind: "pink", f0: 3000, f1: 600, q: 2 }); break;
      case "leafCover": rustle(a, d, t, 0.4); break;
      case "shadow": dark(a, d, t, 0.6); break;
      case "eye": chime(a, d, t, 1400, 1, 0.05); dark(a, d, t, 0.4); break;
      case "hop": footsteps(a, d, t, 1, 0, 0.8); break;
    }
  },

  /** Melee travel from x0 to x1 (board pans) over ms. */
  move(kind: Move, p0: number, p1: number, ms: number) {
    const ab = audioBus(); if (!ab) return;
    const { a } = ab, dur = Math.max(0.12, ms / 1000), t = now(a), d = moving(a, p0, p1, t, dur, 0.15);
    switch (kind) {
      case "charge": case "dash": footsteps(a, d, t, Math.max(3, Math.round(dur / 0.07)), dur / Math.max(3, Math.round(dur / 0.07)), 1.1); whoosh(a, d, t + dur * 0.4, dur * 0.7, 0.8); break;
      case "sneak": footsteps(a, d, t, 3, dur / 3, 0.4); break;
      case "burrow": rumble(a, d, t, dur + 0.2, 0.35); hiss(a, d, { t, dur, vol: 0.15, kind: "brown", type: "lowpass", f0: 600, q: 0.7 }); break;
      case "roll": rumble(a, d, t, dur, 0.3); whoosh(a, d, t, dur, 0.6, 0.7); break;
      case "spin": for (let i = 0; i < 3; i++) whoosh(a, d, t + i * dur / 3, dur / 3, 0.4, 1.2); break;
      case "jab": swish(a, d, t + dur * 0.6); break;
      case "hop": footsteps(a, d, t, 1, 0); whoosh(a, d, t, dur, 0.3); footsteps(a, d, t + dur, 1, 0); break;
      default: // leap, pounce, flip, dive: push off, fly, land
        footsteps(a, d, t, 1, 0, 1.2); whoosh(a, d, t + 0.03, dur, kind === "dive" ? 0.9 : 0.6, kind === "flip" ? 1.2 : 1);
    }
  },

  /** A projectile flying from p0 to p1 for ms: whistle by weight, plus the trail's own sound. */
  flight(shot: Shot, p0: number, p1: number, ms: number) {
    const ab = audioBus(); if (!ab) return;
    const { a } = ab, dur = Math.max(0.15, ms / 1000), t = now(a), d = moving(a, p0, p1, t, dur, 0.18);
    if (shot.path === "beam") { zap(a, voice(a, p1, 0.2), t, 0.35); swell(a, d, t, 0.15, 880); return; }
    const big = (shot.size ?? 1) > 0.9, glowy = shot.tex.startsWith("p:");
    // whistle: higher for small things, falling as it passes (doppler)
    const f = big ? 700 : 1500;
    osc(a, d, { t, dur, vol: glowy ? 0.025 : 0.04, attack: dur * 0.5, f0: f * 1.25, f1: f * 0.8 });
    whoosh(a, d, t, dur, big ? 0.7 : 0.35, big ? 0.8 : 1.3);
    const trail = (shot.trail ?? (glowy ? "spark" : null)) as Trail | null;
    switch (trail) {
      case "fire": fire(a, d, t, dur, 0.22); break;
      case "water": hiss(a, d, { t, dur, vol: 0.12, kind: "white", f0: 1800, f1: 900, q: 1.2 }); break;
      case "leaf": case "spore": rustle(a, d, t, dur, 0.1); break;
      case "spark": case "gold": case "candy": chime(a, d, t, 1760, 2, 0.025); break;
      case "dark": dark(a, d, t, dur); break;
      case "poison": gas(a, d, t, dur); break;
      case "swirl": whoosh(a, d, t, dur, 0.3, 1.5); break;
      default: break;
    }
    if (shot.path === "spiral" || shot.path === "zigzag") hiss(a, d, { t, dur, vol: 0.08, kind: "pink", f0: 900, f1: 2400, q: 6 });
  },

  /** The impact material. heavy = crit or a big hit. */
  impact(kind: Impact, pan: number, heavy: boolean) {
    const ab = audioBus(); if (!ab) return;
    const { a } = ab, d = voice(a, pan, heavy ? 0.3 : 0.18), t = now(a), k = heavy ? 1.3 : 1;
    switch (kind) {
      case "slash": case "xslash": case "arcSlash": swish(a, d, t); play("slice", 0.35 * k, rnd(0.9, 1.1), pan); if (kind === "xslash") { swish(a, d, t + 0.09); play("slice", 0.3, 1.15, pan); } break;
      case "claw": case "scratchLines": swish(a, d, t); play("scratch", 0.4 * k, rnd(0.9, 1.15), pan); break;
      case "stab": case "spikes": case "spikesOut": hiss(a, d, { t, dur: 0.06, vol: 0.3, kind: "white", f0: 3500, q: 4, attack: 0.001 }); thump(a, d, t + 0.01, 0.25 * k, 160); break;
      case "whip": swish(a, d, t); crack(a, d, t + 0.08, 0.45 * k); break;
      case "bite": case "bites": case "pinch": crunch(a, d, t, kind === "bites" ? 5 : 3, 0.35 * k); break;
      case "bigBite": crunch(a, d, t, 4, 0.5 * k); thump(a, d, t, 0.4, 80); break;
      case "fire": fire(a, d, t, 0.6, 0.35 * k); break;
      case "explode": case "quake": boom(a, d, t, 0.55 * k); duck(0.35, 700); if (kind === "quake") rumble(a, d, t, 0.9); break;
      case "splash": case "goo": case "tears": case "fish": splash(a, d, t, kind === "splash" ? 1.2 : 0.8); break;
      case "frost": case "shards": ice(a, d, t); break;
      case "bolt": case "flash": zap(a, d, t, 0.28); break;
      case "leaves": case "petals": case "feathers": case "wind": rustle(a, d, t, 0.45); if (kind === "wind") whoosh(a, d, t, 0.5, 0.5, 0.7); break;
      case "dust": case "dirt": case "chunks": rumble(a, d, t, 0.35, 0.25); break;
      case "wood": play("wood", 0.45 * k, rnd(0.9, 1.1), pan); thump(a, d, t, 0.3, 180); break;
      case "hearts": case "heartSplit": case "stars": case "sparkle": case "confetti": case "notes": case "sunrays": case "moon": case "bloom": case "buffRing": chime(a, d, t, kind === "moon" ? 660 : 1046, 3, 0.05); break;
      case "poison": case "stink": case "spores": case "redCloud": gas(a, d, t, 0.6); break;
      case "darkWisp": case "hex": case "eyes": case "skull": case "shadow": case "drain": dark(a, d, t, 0.7); break;
      case "web": sticky(a, d, t); break;
      case "cardRip": tear(a, d, t); break;
      case "coinBack": case "coinBreak": play("coins", 0.4, 1, pan); break;
      case "pop": case "puff": case "smoke": hiss(a, d, { t, dur: 0.2, vol: 0.2, kind: "pink", f0: 1200, f1: 300, q: 1 }); break;
      case "rings": case "swirl": whoosh(a, d, t, 0.35, 0.3, 1.4); break;
      case "slipper": crack(a, d, t, 0.35); thump(a, d, t, 0.3, 140); break;
      case "hookDrop": case "hookPull": play("metal", 0.3, 1.2, pan); swish(a, d, t); break;
      default: thump(a, d, t, 0.3 * k); break; // burst and anything else: a body hit
    }
    if (heavy) thump(a, d, t, 0.35, 70); // weight on big hits
  },
};

// Audio: Kenney CC0 samples in public/sfx (decoded once) with synthesized fallbacks, mixed on three buses
// (sfx, music, ambience) under one master. Sounds pan with the critter's position; big hits duck the music.
// The battle music and the wind are generated here (no music files needed).
let ctx: AudioContext | null = null;
let muted = localStorage.getItem("critterra.muted") === "1";
let musicOn = localStorage.getItem("critterra.music") !== "0";

type Buses = { master: GainNode; sfx: GainNode; music: GainNode; amb: GainNode; duck: GainNode; verb: GainNode };
let bus: Buses | null = null;

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  localStorage.setItem("critterra.muted", muted ? "1" : "0");
  if (bus && ctx) bus.master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
  return muted;
}
export const isMusicOn = () => musicOn;
export function toggleMusic() {
  musicOn = !musicOn;
  localStorage.setItem("critterra.music", musicOn ? "1" : "0");
  if (bus && ctx) bus.music.gain.setTargetAtTime(musicOn ? MUSIC_VOL : 0, ctx.currentTime, 0.2);
  return musicOn;
}

const MUSIC_VOL = 0.32, AMB_VOL = 0.5;

function audio(): AudioContext {
  ctx ??= new AudioContext();
  if (!bus) {
    const master = ctx.createGain(), sfx = ctx.createGain(), music = ctx.createGain(), amb = ctx.createGain(), duck = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    music.gain.value = musicOn ? MUSIC_VOL : 0;
    amb.gain.value = AMB_VOL;
    // gentle glue on the whole mix so stacked hits don't clip
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
    sfx.connect(master); music.connect(duck).connect(master); amb.connect(master);
    master.connect(comp).connect(ctx.destination);
    // a shared outdoor reverb (generated impulse): sounds get a short tail off the ruins
    const verb = ctx.createGain(), conv = ctx.createConvolver(), wet = ctx.createGain();
    conv.buffer = impulse(ctx, 1.7, 2.6);
    wet.gain.value = 0.5;
    verb.connect(conv).connect(wet).connect(master);
    bus = { master, sfx, music, amb, duck, verb };
  }
  return ctx;
}

/** Stereo impulse response: decaying, slightly darkening noise with a few early reflections. */
function impulse(a: AudioContext, seconds: number, decay: number) {
  const n = Math.floor(a.sampleRate * seconds), buf = a.createBuffer(2, n, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, k = 0.35 + t * 0.55; // later = darker
      lp = lp * k + (Math.random() * 2 - 1) * (1 - k);
      d[i] = lp * Math.pow(1 - t, decay) * 2.2;
    }
    for (const ms of [11, 23, 37, 52]) { const i = Math.floor((ms + ch * 3) * a.sampleRate / 1000); if (i < n) d[i] = (d[i] ?? 0) + 0.5 * Math.exp(-ms / 40); }
  }
  return buf;
}

/** The audio context and buses (for foley.ts and music.ts); null while muted. */
export function audioBus(evenMuted = false): { a: AudioContext; bus: Buses } | null {
  const a = evenMuted ? audio() : ac();
  if (a && a.state === "suspended") void a.resume();
  return a && bus ? { a, bus } : null;
}

/** An output for one sound: pan (-1..1) into the sfx bus, with a reverb send (wet 0..1). */
export function voice(a: AudioContext, pan = 0, wet = 0.15): AudioNode {
  const g = a.createGain();
  g.connect(out(a, pan));
  if (wet > 0) { const s = a.createGain(); s.gain.value = wet; g.connect(s).connect(bus!.verb); }
  return g;
}

function ac(): AudioContext | null {
  if (muted) return null;
  const a = audio();
  if (a.state === "suspended") void a.resume();
  return a;
}

/** Output for one sound: optional stereo pan (-1 left .. 1 right) into the sfx bus. */
function out(a: AudioContext, pan = 0): AudioNode {
  if (!pan || !a.createStereoPanner) return bus!.sfx;
  const p = a.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(bus!.sfx);
  return p;
}

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.15, slide = 0, pan = 0) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out(a, pan));
  o.start(t);
  o.stop(t + dur);
}

function noiseBuffer(a: AudioContext, seconds: number) {
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * seconds), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function noise(dur: number, vol = 0.2) {
  const a = ac();
  if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), g = a.createGain();
  s.buffer = buf;
  g.gain.value = vol;
  s.connect(g).connect(out(a));
  s.start();
}

/** Sample names = files in client/public/sfx/<name>.ogg. */
export const SAMPLES = [
  "punch", "punchHeavy", "crit", "metal", "clang", "glass", "glassLight", "wood", "chop", "soft", "softLight",
  "rock", "tin", "bell", "slice", "draw", "cloth", "flap", "coins", "pluck", "drop", "magic", "heal", "debuff",
  "buff", "miss", "zap", "pop", "scratch", "book", "creak", "step", "snow",
] as const;
export type Sample = (typeof SAMPLES)[number];

const buffers = new Map<string, AudioBuffer>();
let loading: Promise<void> | null = null;

/** Fetch + decode every sample once (call after the first user gesture or at scene start). */
export function loadSamples(): Promise<void> {
  if (loading) return loading;
  const a = audio();
  loading = Promise.all(SAMPLES.map(async (n) => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}sfx/${n}.ogg`);
      if (!r.ok) return;
      buffers.set(n, await a.decodeAudioData(await r.arrayBuffer()));
    } catch { /* missing or undecodable: synth fallback */ }
  })).then(() => undefined);
  return loading;
}

/** Play a sample; returns false if it is not loaded (caller may fall back). `pan` -1 left .. 1 right. */
export function play(name: Sample, vol = 0.5, rate = 1, pan = 0): boolean {
  const a = ac();
  if (!a) return true;
  const b = buffers.get(name);
  if (!b) return false;
  const s = a.createBufferSource(), g = a.createGain();
  s.buffer = b;
  s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  g.gain.value = vol;
  s.connect(g).connect(voice(a, pan, 0.12));
  s.start();
  return true;
}

/** Music dips for a moment (big hits, the Blood Moon). */
export function duck(depth = 0.45, ms = 450) {
  if (!ctx || !bus) return;
  const t = ctx.currentTime, g = bus.duck.gain;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(depth, t, 0.02);
  g.setTargetAtTime(1, t + ms / 1000, 0.18);
}

/** Board x (0..1280) to stereo pan. */
export const panOf = (x: number) => ((x - 640) / 640) * 0.6;

/** A second layer on top of the punch, by the attacking card's class (water slap, wood knock...). */
const CLASS_LAYER: Record<string, [Sample, number, number]> = {
  aquatic: ["drop", 0.35, 0.9], beast: ["punchHeavy", 0.3, 1], bird: ["flap", 0.3, 1.1], bug: ["scratch", 0.3, 1.1],
  plant: ["wood", 0.3, 1], reptile: ["rock", 0.3, 1], dawn: ["bell", 0.2, 1.3], dusk: ["soft", 0.35, 0.8], mech: ["metal", 0.25, 1],
};

export const sfx = {
  click: () => tone(660, 0.06, "square", 0.05),
  hover: () => tone(1320, 0.03, "sine", 0.025),
  step: (pan = 0) => { play("step", 0.22, 1.1, pan); },
  land: (pan = 0) => { play("step", 0.4, 0.75, pan); tone(110, 0.14, "sine", 0.12, -60, pan); },
  card: (pan = 0) => { play("draw", 0.3, 1.15, pan); },
  hit: (pan = 0, cls?: string) => {
    if (!play("punch", 0.42, 1, pan)) { noise(0.12, 0.25); tone(180, 0.12, "triangle", 0.15, -80, pan); }
    const l = cls ? CLASS_LAYER[cls] : undefined;
    if (l) play(l[0], l[1], l[2], pan);
  },
  crit: (pan = 0) => { duck(0.35, 600); if (!play("crit", 0.7, 1, pan)) { noise(0.2, 0.35); tone(520, 0.25, "sawtooth", 0.1, 400, pan); } else play("metal", 0.25, 1.3, pan); },
  shield: (pan = 0) => { if (!play("glassLight", 0.35, 1, pan)) tone(880, 0.15, "sine", 0.06, 200, pan); },
  shatter: (pan = 0) => { if (!play("glass", 0.45, 1, pan)) tone(1200, 0.2, "square", 0.05, -600, pan); },
  heal: (pan = 0) => { if (!play("heal", 0.45, 1, pan)) { tone(520, 0.12, "sine", 0.1, 260, pan); setTimeout(() => tone(780, 0.15, "sine", 0.08, 200, pan), 80); } },
  miss: (pan = 0) => { if (!play("miss", 0.35, 1, pan)) tone(300, 0.15, "sine", 0.08, -150, pan); },
  status: () => tone(440, 0.08, "triangle", 0.06),
  buff: () => { if (!play("buff", 0.35)) tone(660, 0.12, "sine", 0.07, 300); },
  debuff: () => { if (!play("debuff", 0.3)) tone(300, 0.12, "triangle", 0.07, -120); },
  death: (pan = 0) => { duck(0.4, 900); tone(330, 0.5, "sawtooth", 0.08, -260, pan); play("punchHeavy", 0.4, 0.7, pan); },
  lastStand: (pan = 0) => tone(140, 0.4, "square", 0.08, 60, pan),
  energy: () => { if (!play("coins", 0.4)) tone(990, 0.1, "square", 0.05, 300); },
  win: () => { duck(0.2, 1500); [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, "triangle", 0.12), i * 130)); },
  lose: () => { duck(0.2, 1500); [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.35, "triangle", 0.12), i * 180)); },
};

/* ---------- ambience: soft wind over the dunes ---------- */

let wind: { stop: () => void } | null = null;

export function startAmbience() {
  const a = audio();
  if (wind) return;
  const src = a.createBufferSource();
  src.buffer = noiseBuffer(a, 4); src.loop = true;
  const lp = a.createBiquadFilter(); lp.type = "bandpass"; lp.frequency.value = 500; lp.Q.value = 0.6;
  const g = a.createGain(); g.gain.value = 0.05;
  // slow gusts: LFOs on the filter and the level
  const lfo = a.createOscillator(), lfoG = a.createGain();
  lfo.frequency.value = 0.09; lfoG.gain.value = 260; lfo.connect(lfoG).connect(lp.frequency);
  const lfo2 = a.createOscillator(), lfo2G = a.createGain();
  lfo2.frequency.value = 0.13; lfo2G.gain.value = 0.03; lfo2.connect(lfo2G).connect(g.gain);
  src.connect(lp).connect(g).connect(bus!.amb);
  src.start(); lfo.start(); lfo2.start();
  wind = { stop: () => { const t = a.currentTime; g.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { src.stop(); lfo.stop(); lfo2.stop(); }, 1500); } };
}
export function stopAmbience() { wind?.stop(); wind = null; }

/** Music bus level when music is on. */
export const musicLevel = () => (musicOn ? MUSIC_VOL : 0);

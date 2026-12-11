// Adaptive battle music, generated live (no music files).
// Planning: a calm groove (pad, soft bass, kalimba, shaker). Fighting: drums and a driving bass come in, marimba arps.
// Tension (low HP, Last Stand) turns the progression minor and busier; the Blood Moon brings a dark mode and a gong.
// Every card played adds a short motif in its class's own instrument: aquatic marimba drips, beast toms, bird flute,
// bug pizzicato, plant kalimba, reptile hand drums. Crits and knockouts get stingers.
import { audioBus, musicLevel } from "./sfx";

type A = AudioContext;
type Mode = "normal" | "tense" | "blood";
const MIDI = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

const PROG: Record<Mode, number[][]> = {
  normal: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]], // Cmaj7 Am7 Fmaj7 G
  tense: [[57, 60, 64], [53, 57, 60], [50, 53, 57, 62], [52, 56, 59, 64]], // Am F Dm E
  blood: [[57, 60, 64], [58, 62, 65], [57, 60, 64], [52, 56, 59, 62]], // Am Bb Am E7
};

const state = { fight: false, tension: 0, blood: false };
const accents: string[] = [];
let heart = false;

/** What the battle is doing: planning or fighting, tension 0..1 (low HP, Last Stand), Blood Moon. */
export function setMusicState(s: Partial<typeof state>) { Object.assign(state, s); }
/** A card was played: queue its class's motif (played on the next beat, in key). */
export function musicAccent(cls: string) { if (accents.length < 3) accents.push(cls); }
/** Heartbeat under the music while someone is in Last Stand. */
export function setHeartbeat(on: boolean) { heart = on; }

/* ---------- instruments ---------- */

let noiseBuf: AudioBuffer | null = null;
function nb(a: A) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function env(a: A, t: number, vol: number, attack: number, dur: number) {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  return g;
}
function tone(a: A, d: AudioNode, t: number, f: number, dur: number, vol: number, type: OscillatorType = "sine", attack = 0.005, glide?: number) {
  const o = a.createOscillator(), g = env(a, t, vol, attack, dur);
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
  o.connect(g).connect(d); o.start(t); o.stop(t + dur + 0.05);
}
function noise(a: A, d: AudioNode, t: number, dur: number, vol: number, type: BiquadFilterType, f: number, q = 1) {
  const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = env(a, t, vol, 0.001, dur);
  s.buffer = nb(a); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  s.connect(fl).connect(g).connect(d); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function filtered(a: A, d: AudioNode, t: number, f: number, dur: number, vol: number, type: OscillatorType, cut0: number, cut1: number, attack = 0.005, q = 2) {
  const o = a.createOscillator(), fl = a.createBiquadFilter(), g = env(a, t, vol, attack, dur);
  o.type = type; o.frequency.value = f;
  fl.type = "lowpass"; fl.Q.value = q; fl.frequency.setValueAtTime(cut0, t); fl.frequency.exponentialRampToValueAtTime(cut1, t + dur);
  o.connect(fl).connect(g).connect(d); o.start(t); o.stop(t + dur + 0.05);
}

const I = {
  pad: (a: A, d: AudioNode, t: number, f: number, dur: number, vol: number) => {
    for (const det of [0.997, 1.003]) filtered(a, d, t, f * det, dur, vol, "sawtooth", 1300, 700, dur * 0.35, 0.5);
  },
  bass: (a: A, d: AudioNode, t: number, f: number, dur: number, vol: number, pluck: boolean) => {
    if (pluck) filtered(a, d, t, f, dur, vol * 0.8, "sawtooth", 1100, 140, 0.004, 4);
    tone(a, d, t, f, dur, vol, "sine", 0.006);
  },
  kick: (a: A, d: AudioNode, t: number, vol: number) => { tone(a, d, t, 150, 0.28, vol, "sine", 0.002, 42); noise(a, d, t, 0.02, vol * 0.3, "lowpass", 2500); },
  snare: (a: A, d: AudioNode, t: number, vol: number) => { noise(a, d, t, 0.16, vol, "highpass", 1400); tone(a, d, t, 190, 0.09, vol * 0.6, "triangle", 0.001, 150); },
  hat: (a: A, d: AudioNode, t: number, vol: number, open = false) => noise(a, d, t, open ? 0.14 : 0.035, vol, "highpass", 7500),
  shaker: (a: A, d: AudioNode, t: number, vol: number) => noise(a, d, t, 0.07, vol, "bandpass", 6500, 1.5),
  rim: (a: A, d: AudioNode, t: number, vol: number) => { noise(a, d, t, 0.02, vol, "bandpass", 2200, 6); tone(a, d, t, 820, 0.03, vol * 0.5, "square"); },
  tom: (a: A, d: AudioNode, t: number, f: number, vol: number) => { tone(a, d, t, f, 0.32, vol, "sine", 0.002, f * 0.62); noise(a, d, t, 0.05, vol * 0.3, "lowpass", 1200); },
  marimba: (a: A, d: AudioNode, t: number, f: number, vol: number) => { tone(a, d, t, f, 0.4, vol); tone(a, d, t, f * 3.93, 0.08, vol * 0.3); tone(a, d, t, f * 9.2, 0.03, vol * 0.12); },
  kalimba: (a: A, d: AudioNode, t: number, f: number, vol: number) => { tone(a, d, t, f, 0.7, vol); tone(a, d, t, f * 5.4, 0.12, vol * 0.18); tone(a, d, t, f * 2.01, 0.25, vol * 0.12); },
  flute: (a: A, d: AudioNode, t: number, f: number, dur: number, vol: number) => {
    const o = a.createOscillator(), l = a.createOscillator(), lg = a.createGain(), g = env(a, t, vol, 0.05, dur);
    o.frequency.value = f; l.frequency.value = 5.2; lg.gain.value = f * 0.008;
    l.connect(lg).connect(o.frequency); o.connect(g).connect(d);
    o.start(t); l.start(t); o.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
    noise(a, d, t, Math.min(0.12, dur), vol * 0.25, "bandpass", f * 2, 4); // breath
  },
  pizz: (a: A, d: AudioNode, t: number, f: number, vol: number) => filtered(a, d, t, f, 0.22, vol, "sawtooth", 2600, 300, 0.003, 1.5),
  handDrum: (a: A, d: AudioNode, t: number, f: number, vol: number) => { tone(a, d, t, f * 1.3, 0.22, vol, "sine", 0.002, f); noise(a, d, t, 0.06, vol * 0.5, "bandpass", 500, 2); },
  gong: (a: A, d: AudioNode, t: number, f: number, vol: number) => {
    for (const [m, v, dur] of [[1, 1, 4], [1.48, 0.5, 3], [2.15, 0.35, 2.4], [2.92, 0.25, 1.6], [4.1, 0.12, 1]] as const) tone(a, d, t, f * m, dur, vol * v, "sine", 0.01);
    noise(a, d, t, 0.6, vol * 0.4, "bandpass", 300, 1);
  },
  stab: (a: A, d: AudioNode, t: number, chord: number[], vol: number) => {
    for (const n of chord) for (const det of [0.995, 1.005]) filtered(a, d, t, MIDI(n + 12) * det, 0.35, vol, "sawtooth", 4000, 600, 0.004, 1);
    noise(a, d, t, 0.18, vol * 1.5, "bandpass", 1800, 0.8);
    tone(a, d, t, MIDI(chord[0]! - 12), 0.5, vol * 3, "sine", 0.003);
  },
};

/** The class motif, in key over the current chord. */
function motif(a: A, d: AudioNode, t: number, cls: string, chord: number[], beat: number) {
  const up = chord.map((n) => n + 12), e = beat / 2, s = beat / 4;
  switch (cls) {
    case "aquatic": up.slice(0, 3).forEach((n, i) => I.marimba(a, d, t + i * s, MIDI(n + 12), 0.07)); I.marimba(a, d, t + 3 * s, MIDI(up[0]! + 24), 0.05); break;
    case "beast": [0, 1, 2].forEach((i) => I.tom(a, d, t + i * s, [180, 140, 100][i]!, 0.22)); break;
    case "bird": I.flute(a, d, t, MIDI(up[2] ?? up[0]!), e, 0.07); I.flute(a, d, t + e, MIDI((up[2] ?? up[0]!) + 2), s, 0.06); I.flute(a, d, t + e + s, MIDI(up[2] ?? up[0]!), e, 0.06); break;
    case "bug": up.slice(0, 3).reverse().forEach((n, i) => I.pizz(a, d, t + i * s, MIDI(n), 0.09)); break;
    case "plant": [0, 2, 1].forEach((k, i) => I.kalimba(a, d, t + i * e * 0.75, MIDI(up[k] ?? up[0]!), 0.08)); break;
    case "reptile": I.handDrum(a, d, t, 120, 0.2); I.handDrum(a, d, t + s, 160, 0.14); I.handDrum(a, d, t + e, 110, 0.2); I.marimba(a, d, t + e, MIDI(chord[0]!), 0.06); break;
    default: I.kalimba(a, d, t, MIDI(up[0]!), 0.07); I.kalimba(a, d, t + e, MIDI(up[1] ?? up[0]!), 0.06);
  }
}

/* ---------- scheduler ---------- */

let timer = 0;
let mixNode: AudioNode | null = null;
let mode: Mode = "normal";

/** A one-off hit over the music: "crit", "kill" or "bloodMoon". */
export function musicStinger(kind: "crit" | "kill" | "bloodMoon") {
  const ab = audioBus();
  if (!ab || !mixNode) return;
  const { a } = ab, t = a.currentTime + 0.01, chord = PROG[mode][0]!;
  if (kind === "crit") I.stab(a, mixNode, t, chord, 0.03);
  if (kind === "kill") { filtered(a, mixNode, t, MIDI(chord[0]! - 12), 0.5, 0.08, "sawtooth", 1400, 300, 0.01, 1); filtered(a, mixNode, t + 0.25, MIDI(chord[0]! - 17), 0.9, 0.08, "sawtooth", 1200, 200, 0.01, 1); I.tom(a, mixNode, t, 90, 0.3); }
  if (kind === "bloodMoon") I.gong(a, mixNode, t, 82, 0.14);
}

export function startMusic() {
  const ab = audioBus(true); // runs even while muted (the master gain is 0), so unmuting brings it back
  if (!ab || timer) return;
  const { a, bus } = ab;
  const mix = a.createBiquadFilter(); mix.type = "lowpass"; mix.frequency.value = 7000;
  // a little room on the music too
  const send = a.createGain(); send.gain.value = 0.25;
  mix.connect(bus.music); mix.connect(send).connect(bus.verb);
  mixNode = mix;
  let step = 0, next = a.currentTime + 0.2, bar = 0;
  let seed = 11;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const tick = () => {
    while (next < a.currentTime + 0.4) {
      const bpm = state.fight ? 112 + state.tension * 10 : 92;
      const beat = 60 / bpm, e = step % 8, t = next;
      if (e === 0) {
        mode = state.blood ? "blood" : state.tension > 0.55 ? "tense" : "normal";
        bar++;
      }
      const prog = PROG[mode], chord = prog[(bar - 1) % prog.length]!;
      const fight = state.fight, busy = state.tension > 0.5 || state.blood;
      // pad
      if (e === 0) for (const n of chord) I.pad(a, mix, t, MIDI(n), beat * 4.1, fight ? 0.012 : 0.017);
      // bass
      if (fight) { if ([0, 3, 4, 6].includes(e)) I.bass(a, mix, t, MIDI(chord[0]! - 24 + (e === 6 ? 7 : 0)), beat * 0.45, 0.13, true); }
      else if (e === 0 || e === 4) I.bass(a, mix, t, MIDI(chord[0]! - 24), beat * 1.6, 0.13, false);
      // drums
      if (fight) {
        if (e === 0 || e === 4 || (busy && e === 3)) I.kick(a, mix, t, 0.32);
        if (e === 2 || e === 6) I.snare(a, mix, t, 0.11);
        I.hat(a, mix, t, e % 2 ? 0.05 : 0.035, e === 7 && busy);
        if (busy) I.hat(a, mix, t + beat / 4, 0.025);
        if (bar % 4 === 0 && e >= 6 && state.tension > 0.3) I.tom(a, mix, t, e === 6 ? 160 : 110, 0.16);
      } else {
        if (e % 2 === 1) I.shaker(a, mix, t, 0.04);
        if (e === 4) I.rim(a, mix, t, 0.05);
      }
      // lead
      if (fight) {
        if (rnd() < 0.55) { const n = chord[Math.floor(rnd() * chord.length)]! + 12 + (rnd() < 0.3 ? 12 : 0); I.marimba(a, mix, t, MIDI(n), 0.04); }
      } else if (e % 2 === 0 && rnd() < 0.4) {
        const pent = [0, 2, 4, 7, 9], root = mode === "normal" ? 72 : 69;
        I.kalimba(a, mix, t, MIDI(root + pent[Math.floor(rnd() * 5)]!), 0.045);
      }
      // class motifs from the cards being played
      if (e % 2 === 0 && accents.length) motif(a, mix, t, accents.shift()!, chord, beat);
      // heartbeat (Last Stand)
      if (heart && (e === 0 || e === 4)) { I.tom(a, mix, t, 62, 0.3); I.tom(a, mix, t + 0.16, 55, 0.22); }
      step++; next += beat / 2;
    }
  };
  timer = window.setInterval(tick, 90);
  tick();
  const g = bus.music.gain;
  g.cancelScheduledValues(a.currentTime);
  g.setValueAtTime(0, a.currentTime);
  g.linearRampToValueAtTime(musicLevel(), a.currentTime + 2);
  Object.assign(state, { fight: false, tension: 0, blood: false });
  accents.length = 0; heart = false;
}

export function stopMusic() {
  const ab = audioBus(true);
  if (!timer) return;
  window.clearInterval(timer);
  timer = 0;
  const node = mixNode;
  mixNode = null;
  if (!ab) { node?.disconnect(); return; }
  const { a, bus } = ab, g = bus.music.gain, t = a.currentTime;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(0, t, 0.25);
  setTimeout(() => { node?.disconnect(); g.setValueAtTime(musicLevel(), a.currentTime); }, 1600);
}

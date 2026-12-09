// 50 starting sounds for the Take 5, built from parameter values (not copied from any factory bank).
// Focus: dub / dub-techno chords and leads, plus a few pads, basses and keys.
// They are starting points: drag one onto a slot, then randomize at 5-20 % for close variations.

import { PARAM_BY_ID, initPatch, setValue } from './params';
import { setName } from './sysex';

export type Category = 'Dub Chord' | 'Lead' | 'Pad' | 'Bass' | 'Keys' | 'FX';

export interface Template {
  name: string;
  category: Category;
  build: () => Uint8Array;
}

// Oscillator shape positions (continuous sine → saw → pulse)
const SINE = 0, TRI = 60, SAW = 127, SQR = 169, PULSE = 215, THIN = 245;
// Effect types
const FX = { delay: 1, bbd: 2, tape1: 3, tape2: 4, chorus: 5, flanger: 6, phaser: 7, hpf: 8, dist: 9, ring: 10, rotary: 11, lofi: 12 };
// Mod sources / destinations
const SRC = { lfo1: 3, lfo2: 4, env1: 5, env2: 6, wheel: 9, press: 10, vel: 14, note: 15, random: 17 };
const DST = { o1fine: 3, o2fine: 4, allFine: 5, o1shape: 6, o2shape: 7, allShape: 8, o2lvl: 10, cutoff: 15, reso: 16, pan: 18, fxMix: 19, fxTime: 20, fxMisc: 21, rvbMix: 22, lfo1amt: 29, lfo2amt: 30 };

type Vals = Record<string, number>;
type Mod = [src: number, amount: number, dst: number]; // amount -64..+63 (stored 127 = 0)

/** Envelope amount helper: -127..+127 → stored 0..254 (127 = 0). */
const envAmt = (x: number) => 127 + x;

function make(name: string, vals: Vals, mods: Mod[] = [], chord?: number[]): Uint8Array {
  const d = initPatch();
  // sensible defaults for every sound
  const base: Vals = {
    'osc1.shape': SAW, 'osc2.shape': SAW, 'mixer.osc1': 110, 'mixer.osc2': 0, 'mixer.sub': 0, 'mixer.noise': 64,
    'filter.cutoff': 600, 'filter.resonance': 20, 'filter.keyAmount': 64, 'env1.amount': envAmt(40),
    'env1.attack': 0, 'env1.decay': 50, 'env1.sustain': 40, 'env1.release': 30,
    'env2.attack': 0, 'env2.decay': 60, 'env2.sustain': 110, 'env2.release': 30, 'env2.amount': 127,
    'fx.on': 0, 'reverb.on': 0, 'reverb.mix': 40, 'reverb.size': 120, 'reverb.predelay': 20, 'reverb.decay': 140, 'reverb.tone': 128,
    'program.volume': 110, 'character.vintage': 20, 'unison.detune': 2,
  };
  for (const [k, v] of Object.entries({ ...base, ...vals })) setValue(d, PARAM_BY_ID[k], v);
  mods.forEach(([src, amt, dst], i) => {
    setValue(d, PARAM_BY_ID[`mod${i + 1}.source`], src);
    setValue(d, PARAM_BY_ID[`mod${i + 1}.amount`], 127 + amt);
    setValue(d, PARAM_BY_ID[`mod${i + 1}.destination`], dst);
  });
  if (chord) {
    // Chord memory: semitones above the lowest note (127 = empty), played in unison mode.
    for (let i = 0; i < 5; i++) d[38 + i] = chord[i] ?? 127;
    setValue(d, PARAM_BY_ID['unison.on'], 1);
    setValue(d, PARAM_BY_ID['unison.voices'], Math.min(5, chord.length));
    setValue(d, PARAM_BY_ID['unison.detune'], 0);
  }
  setName(d, name);
  return d;
}

// Shared building blocks
const dubDelay = (time = 150, fb = 150, mix = 70, type = FX.tape1): Vals => ({ 'fx.on': 1, 'fx.type': type, 'fx.time': time, 'fx.mix': mix, 'fx.misc': fb });
const bigVerb = (mix = 60, decay = 200): Vals => ({ 'reverb.on': 1, 'reverb.mix': mix, 'reverb.decay': decay, 'reverb.size': 90, 'reverb.predelay': 40, 'reverb.tone': 110 });
const stab = (decay = 35, cut = 300, amt = 70): Vals => ({
  'filter.cutoff': cut, 'env1.amount': envAmt(amt), 'env1.attack': 0, 'env1.decay': decay, 'env1.sustain': 0, 'env1.release': decay - 5,
  'env2.attack': 0, 'env2.decay': decay + 10, 'env2.sustain': 0, 'env2.release': decay,
});
const leadEnv: Vals = { 'env2.attack': 0, 'env2.decay': 70, 'env2.sustain': 120, 'env2.release': 35, 'env1.attack': 0, 'env1.decay': 60, 'env1.sustain': 60, 'env1.release': 40 };
const glide = (rate: number): Vals => ({ 'glide.on': 1, 'osc1.glideRate': rate, 'osc2.glideRate': rate });
const detune = (c = 712): Vals => ({ 'osc2.fine': c, 'mixer.osc2': 100 });

// Chords (semitones above the lowest note)
const MIN7 = [0, 3, 7, 10], MIN9 = [0, 3, 7, 10, 14], MIN11 = [0, 7, 10, 15, 17], SUS = [0, 5, 7, 12], M7 = [0, 4, 7, 11], FIFTHS = [0, 7, 14, 19];

const T = (name: string, category: Category, vals: Vals, mods: Mod[] = [], chord?: number[]): Template =>
  ({ name, category, build: () => make(name, vals, mods, chord) });

export const TEMPLATES: Template[] = [
  // ---------------- Dub chords (20) ----------------
  T('Dub Stab Classic', 'Dub Chord', { ...stab(32, 260, 60), ...dubDelay(160, 170, 75), ...bigVerb(45), 'osc2.shape': SQR, ...detune(706), 'filter.resonance': 70 }),
  T('Basic Channel Mist', 'Dub Chord', { ...stab(45, 180, 55), ...dubDelay(190, 200, 85, FX.tape2), ...bigVerb(70, 230), 'filter.resonance': 110, 'mixer.noise': 74 }, [[SRC.lfo1, 8, DST.cutoff]]),
  T('Echospace Chord', 'Dub Chord', { ...stab(55, 220, 50), ...dubDelay(140, 190, 80, FX.bbd), ...bigVerb(65, 220), ...detune(709), 'lfo1.frequency': 40, 'lfo1.amount': 30, 'lfo1.destination': DST.cutoff }),
  T('Rhythm Wash', 'Dub Chord', { ...stab(40, 240, 65), ...dubDelay(128, 210, 90), ...bigVerb(55), 'osc1.shape': SQR, 'osc2.shape': SAW, ...detune(704), 'fx.sync': 1, 'fx.syncRate': 5 }),
  T('Deep Minor 7 1F', 'Dub Chord', { ...stab(38, 240, 60), ...dubDelay(160, 180, 80), ...bigVerb(50) }, [[SRC.vel, 15, DST.cutoff]], MIN7),
  T('Minor 9 Stab 1F', 'Dub Chord', { ...stab(30, 300, 55), ...dubDelay(150, 170, 75, FX.tape2), ...bigVerb(50), 'osc1.shape': SQR }, [[SRC.vel, 15, DST.cutoff]], MIN9),
  T('Minor 11 Haze 1F', 'Dub Chord', { ...stab(50, 200, 45), ...dubDelay(180, 200, 85), ...bigVerb(70, 240), 'filter.resonance': 90 }, [[SRC.lfo1, 6, DST.cutoff]], MIN11),
  T('Sus4 Dub 1F', 'Dub Chord', { ...stab(36, 280, 60), ...dubDelay(170, 160, 75, FX.bbd), ...bigVerb(55) }, [], SUS),
  T('Fifth Stack 1F', 'Dub Chord', { ...stab(42, 260, 58), ...dubDelay(140, 190, 70), ...bigVerb(60), 'osc1.shape': PULSE }, [], FIFTHS),
  T('Maj7 Drift 1F', 'Dub Chord', { ...stab(60, 330, 40), ...dubDelay(200, 150, 65, FX.tape2), ...bigVerb(60), 'character.vintage': 70 }, [[SRC.lfo2, 5, DST.allFine]], M7),
  T('Tape Dub Pluck', 'Dub Chord', { ...stab(28, 350, 70), ...dubDelay(110, 220, 95, FX.tape2), ...bigVerb(40), 'character.vintage': 60 }),
  T('Hollow Pulse Chord', 'Dub Chord', { ...stab(40, 260, 55), ...dubDelay(150, 180, 80), ...bigVerb(55), 'osc1.shape': THIN, 'osc2.shape': PULSE, ...detune(703), 'filter.resonance': 60 }, [[SRC.lfo1, 10, DST.o1shape]]),
  T('Filtered Fog', 'Dub Chord', { ...stab(70, 150, 45), ...dubDelay(220, 210, 90, FX.bbd), ...bigVerb(80, 250), 'filter.resonance': 140, 'mixer.noise': 80 }, [[SRC.lfo1, 12, DST.cutoff]]),
  T('Snappy Skank', 'Dub Chord', { ...stab(18, 420, 70), ...dubDelay(96, 140, 60), ...bigVerb(30), 'osc1.shape': SQR, 'filter.drive': 30 }),
  T('Reggae Organ Skank', 'Dub Chord', { ...stab(22, 520, 40), 'osc1.shape': SQR, 'osc2.shape': SQR, 'osc2.octave': 3, 'mixer.osc2': 70, ...dubDelay(110, 120, 50, FX.bbd), 'reverb.on': 1, 'reverb.mix': 30 }),
  T('Phaser Dub Chord', 'Dub Chord', { ...stab(45, 260, 55), 'fx.on': 1, 'fx.type': FX.phaser, 'fx.time': 40, 'fx.mix': 90, 'fx.misc': 160, ...bigVerb(60, 220) }),
  T('Resonant Dub Ping', 'Dub Chord', { ...stab(25, 200, 85), 'filter.resonance': 180, ...dubDelay(160, 200, 85), ...bigVerb(55) }, [[SRC.vel, 20, DST.cutoff]]),
  T('Dusty Lo-Fi Chord', 'Dub Chord', { ...stab(40, 280, 55), 'fx.on': 1, 'fx.type': FX.lofi, 'fx.time': 60, 'fx.mix': 80, 'fx.misc': 90, ...bigVerb(55), 'character.vintage': 90 }),
  T('Wide Detuned Stab', 'Dub Chord', { ...stab(34, 300, 60), ...detune(720), ...dubDelay(150, 170, 75, FX.delay), ...bigVerb(50) }, [[SRC.lfo2, 6, DST.pan]]),
  T('Sub Chord Thump', 'Dub Chord', { ...stab(30, 230, 60), 'mixer.sub': 90, 'osc1.shape': SQR, ...dubDelay(140, 160, 70), ...bigVerb(40) }),

  // ---------------- Leads (16) ----------------
  T('Prophet Sync Lead', 'Lead', { ...leadEnv, 'osc.sync': 1, 'osc2.octave': 3, 'mixer.osc1': 0, 'mixer.osc2': 115, 'filter.cutoff': 700, 'env1.amount': envAmt(30), ...glide(20), ...dubDelay(120, 100, 40, FX.delay) }, [[SRC.env1, 40, DST.o2fine], [SRC.wheel, 30, DST.o2fine]]),
  T('Smooth Saw Lead', 'Lead', { ...leadEnv, ...detune(708), 'filter.cutoff': 650, 'filter.resonance': 40, ...glide(25), ...dubDelay(130, 110, 45), ...bigVerb(30) }, [[SRC.wheel, 20, DST.lfo1amt]]),
  T('Square Hero', 'Lead', { ...leadEnv, 'osc1.shape': SQR, 'osc2.shape': SQR, ...detune(705), 'filter.cutoff': 720, 'filter.drive': 40, ...glide(18), ...dubDelay(140, 120, 50) }),
  T('Thin Pulse Lead', 'Lead', { ...leadEnv, 'osc1.shape': THIN, 'mixer.osc2': 0, 'filter.cutoff': 800, 'filter.resonance': 60, ...glide(15), ...dubDelay(120, 90, 35) }, [[SRC.lfo2, 14, DST.o1shape]]),
  T('Mono Glide Lead', 'Lead', { ...leadEnv, ...detune(712), 'unison.on': 1, 'unison.voices': 2, 'unison.detune': 3, ...glide(40), 'filter.cutoff': 620, 'filter.resonance': 70, ...dubDelay(150, 130, 50) }),
  T('Vintage Whistle', 'Lead', { ...leadEnv, 'osc1.shape': SINE, 'osc2.shape': TRI, 'osc2.octave': 3, 'mixer.osc2': 60, 'filter.cutoff': 900, ...glide(22), ...bigVerb(45), 'character.vintage': 80, 'lfo1.frequency': 120, 'lfo1.amount': 12, 'lfo1.destination': DST.allFine }),
  T('Acid Squelch', 'Lead', { ...leadEnv, 'osc1.shape': SAW, 'mixer.osc2': 0, 'filter.cutoff': 250, 'filter.resonance': 200, 'env1.amount': envAmt(90), 'env1.decay': 40, 'env1.sustain': 10, ...glide(30), 'character.overdrive': 40 }),
  T('Dub Siren Lead', 'Lead', { ...leadEnv, 'osc1.shape': SQR, 'mixer.osc2': 0, 'filter.cutoff': 750, ...dubDelay(170, 210, 85, FX.tape1), ...bigVerb(50), 'lfo1.frequency': 90, 'lfo1.amount': 80, 'lfo1.destination': DST.o1fine }, [[SRC.wheel, 40, DST.lfo1amt]]),
  T('Melodica Dub', 'Lead', { ...leadEnv, 'osc1.shape': SQR, 'osc2.shape': SAW, 'mixer.osc2': 60, 'env2.attack': 8, 'filter.cutoff': 520, 'filter.resonance': 30, 'mixer.noise': 76, ...dubDelay(140, 160, 70), ...bigVerb(45) }, [[SRC.press, 20, DST.cutoff]]),
  T('Screamer', 'Lead', { ...leadEnv, ...detune(714), 'filter.cutoff': 760, 'filter.resonance': 120, 'filter.drive': 80, 'character.overdrive': 70, ...glide(20), ...dubDelay(110, 120, 40) }),
  T('FM Bell Lead', 'Lead', { ...leadEnv, 'osc.fm': 1, 'osc1.shape': SINE, 'osc2.shape': SINE, 'osc2.octave': 4, 'mixer.osc2': 50, 'filter.cutoff': 900, 'env2.sustain': 70, ...dubDelay(150, 140, 55), ...bigVerb(40) }, [[SRC.env1, 30, DST.o2lvl]]),
  T('Sync Sweep', 'Lead', { ...leadEnv, 'osc.sync': 1, 'mixer.osc1': 0, 'mixer.osc2': 115, 'filter.cutoff': 760, ...glide(25), 'lfo2.frequency': 60, 'lfo2.amount': 60, 'lfo2.destination': DST.o2fine, ...dubDelay(140, 140, 55) }),
  T('Soft Flute', 'Lead', { ...leadEnv, 'osc1.shape': TRI, 'mixer.osc2': 0, 'mixer.noise': 80, 'env2.attack': 15, 'filter.cutoff': 480, 'filter.resonance': 30, ...bigVerb(55), 'lfo1.frequency': 110, 'lfo1.amount': 8, 'lfo1.destination': DST.allFine }),
  T('Hoover-ish', 'Lead', { ...leadEnv, 'osc1.shape': PULSE, 'osc2.shape': SAW, ...detune(730), 'unison.on': 1, 'unison.voices': 5, 'unison.detune': 6, ...glide(45), 'filter.cutoff': 700, 'fx.on': 1, 'fx.type': FX.chorus, 'fx.mix': 90, 'fx.time': 60, 'fx.misc': 100 }),
  T('Ringing Lead', 'Lead', { ...leadEnv, 'osc1.shape': SAW, 'filter.cutoff': 760, 'fx.on': 1, 'fx.type': FX.ring, 'fx.time': 120, 'fx.mix': 60, 'fx.misc': 128, ...bigVerb(35) }),
  T('Pressure Lead', 'Lead', { ...leadEnv, ...detune(706), 'filter.cutoff': 450, 'filter.resonance': 80, ...glide(20), ...dubDelay(140, 130, 50) }, [[SRC.press, 35, DST.cutoff], [SRC.wheel, 25, DST.lfo1amt]]),

  // ---------------- Pads (5) ----------------
  T('Dub Pad Swell', 'Pad', { ...detune(710), 'env2.attack': 70, 'env2.release': 80, 'env1.attack': 70, 'env1.release': 80, 'filter.cutoff': 350, ...dubDelay(180, 170, 70, FX.bbd), ...bigVerb(70, 240) }, [[SRC.lfo1, 8, DST.cutoff]]),
  T('Warm Strings', 'Pad', { ...detune(712), 'env2.attack': 55, 'env2.release': 70, 'filter.cutoff': 500, 'fx.on': 1, 'fx.type': FX.chorus, 'fx.mix': 90, 'fx.time': 50, 'fx.misc': 90, ...bigVerb(55) }),
  T('Glass Drift', 'Pad', { 'osc1.shape': PULSE, 'osc2.shape': SINE, 'osc2.octave': 3, 'mixer.osc2': 70, 'env2.attack': 60, 'env2.release': 85, 'filter.cutoff': 650, ...bigVerb(75, 250) }, [[SRC.lfo2, 15, DST.o1shape]]),
  T('Noise Wind', 'Pad', { 'mixer.osc1': 0, 'mixer.noise': 127, 'filter.cutoff': 400, 'filter.resonance': 170, 'env2.attack': 80, 'env2.release': 90, ...bigVerb(70, 250), 'lfo1.frequency': 20, 'lfo1.amount': 70, 'lfo1.destination': DST.cutoff }),
  T('Sub Drone', 'Pad', { 'osc1.shape': SQR, 'mixer.sub': 100, 'env2.attack': 60, 'env2.release': 80, 'filter.cutoff': 260, 'filter.resonance': 90, ...dubDelay(200, 200, 70, FX.tape2), ...bigVerb(60) }),

  // ---------------- Bass (4) ----------------
  T('Dub Sub Bass', 'Bass', { 'osc1.shape': SINE, 'osc1.octave': 1, 'mixer.sub': 90, 'filter.cutoff': 260, 'env1.amount': envAmt(20), 'env2.decay': 70, 'env2.sustain': 100, 'env2.release': 20 }),
  T('Steppers Bass', 'Bass', { 'osc1.shape': SQR, 'osc1.octave': 1, 'mixer.sub': 80, 'filter.cutoff': 220, 'filter.resonance': 40, 'env1.amount': envAmt(45), 'env1.decay': 35, 'env1.sustain': 10, 'filter.drive': 40 }),
  T('Rubber Bass', 'Bass', { 'osc1.shape': SAW, 'osc1.octave': 1, ...detune(704), 'filter.cutoff': 180, 'filter.resonance': 120, 'env1.amount': envAmt(70), 'env1.decay': 30, 'env1.sustain': 0, ...glide(15) }),
  T('Reese Bass', 'Bass', { 'osc1.octave': 1, 'osc2.octave': 1, ...detune(725), 'filter.cutoff': 330, 'filter.resonance': 50, 'character.overdrive': 40, 'unison.on': 1, 'unison.voices': 2, 'unison.detune': 4 }),

  // ---------------- Keys / FX (5) ----------------
  T('EP Pluck', 'Keys', { 'osc1.shape': TRI, 'osc2.shape': SINE, 'osc2.octave': 3, 'mixer.osc2': 40, ...stab(55, 500, 30), 'env2.sustain': 30, 'fx.on': 1, 'fx.type': FX.chorus, 'fx.mix': 70, 'fx.time': 40, 'fx.misc': 80, ...bigVerb(35) }, [[SRC.vel, 20, DST.cutoff]]),
  T('Clav Funk', 'Keys', { 'osc1.shape': THIN, ...stab(25, 600, 50), 'filter.resonance': 80, 'fx.on': 1, 'fx.type': FX.phaser, 'fx.mix': 70, 'fx.time': 70, 'fx.misc': 120 }),
  T('Rotary Organ', 'Keys', { 'osc1.shape': SINE, 'osc2.shape': SINE, 'osc2.octave': 3, 'mixer.osc2': 90, 'mixer.sub': 60, 'filter.cutoff': 900, 'env2.sustain': 127, 'env2.release': 10, 'fx.on': 1, 'fx.type': FX.rotary, 'fx.mix': 100, 'fx.time': 100, 'fx.misc': 80 }),
  T('Dub Siren FX', 'FX', { 'osc1.shape': SQR, 'mixer.osc2': 0, 'filter.cutoff': 800, 'lfo1.frequency': 150, 'lfo1.amount': 120, 'lfo1.destination': DST.o1fine, 'lfo1.shape': 0, ...dubDelay(200, 230, 90, FX.tape2), ...bigVerb(60) }, [[SRC.wheel, 50, DST.lfo1amt]]),
  T('Spring Snare Hit', 'FX', { 'mixer.osc1': 0, 'mixer.noise': 120, 'filter.cutoff': 650, 'filter.resonance': 60, ...stab(20, 650, 40), ...dubDelay(150, 200, 80, FX.tape1), ...bigVerb(80, 250) }),
];

if (TEMPLATES.length !== 50) console.warn(`templates: ${TEMPLATES.length}, expected 50`);

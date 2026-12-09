// Take 5 program parameter map: byte offsets in the unpacked 4102-byte program.
// Offsets follow community analysis of Sequential's factory banks (Take 5 OS 2.x).
// Parameters marked `unsure` are matched by position/statistics but not confirmed on hardware.

export type Kind = 'knob' | 'enum' | 'toggle' | 'steps';

export interface Param {
  id: string;
  label: string; // panel silkscreen label
  name: string; // full name
  section: SectionId;
  kind: Kind;
  offset: number;
  offset2?: number; // high byte for 16-bit little-endian values
  min: number;
  max: number;
  center?: number; // bipolar centre value
  labels?: string[];
  randomMin?: number; // narrower range for randomizer
  randomMax?: number;
  lockedByDefault?: boolean;
  nrpn?: number;
  unsure?: boolean;
}

export type SectionId =
  | 'osc' | 'mixer' | 'filter' | 'env' | 'lfo' | 'mod' | 'fx' | 'reverb' | 'character' | 'unison' | 'arp' | 'program';

export const SECTION_TITLES: Record<SectionId, string> = {
  osc: 'Oscillators', mixer: 'Mixer', filter: 'Filter', env: 'Envelopes', lfo: 'LFO', mod: 'Modulation',
  fx: 'Effect', reverb: 'Reverb', character: 'Character', unison: 'Unison', arp: 'Clock / Arp', program: 'Program',
};

export const MOD_SOURCES = [
  'Off', 'Osc 2', 'Noise', 'LFO 1', 'LFO 2', 'Env 1', 'Env 2', 'Voice Spread', 'Pitch Bend', 'Mod Wheel',
  'Pressure', 'Breath', 'Foot', 'Expression', 'Velocity', 'Note Num', 'Filter Out', 'Random', 'DC', 'Audio Out',
];

export const MOD_DESTS = [
  'Off', 'Osc1 Oct', 'Osc2 Oct', 'Osc1 Fine', 'Osc2 Fine', 'Osc All Fine', 'Osc1 Shape', 'Osc2 Shape', 'Osc All Shape',
  'Osc1 Level', 'Osc2 Level', 'FM Level', 'Sub Level', 'Noise', 'Drive', 'Cutoff', 'Resonance', 'Overdrive', 'Pan',
  'FX Mix', 'FX Time', 'FX Misc', 'Rvb Mix', 'Rvb Size', 'Rvb PreDly', 'Rvb Decay', 'Rvb Tone', 'LFO1 Freq',
  'LFO2 Freq', 'LFO1 Amt', 'LFO2 Amt', 'Env1 Amt', 'Env2 Amt', 'Env1 Atk', 'Env2 Atk', 'Env1 Dcy', 'Env2 Dcy',
  'Env1 Rel', 'Env2 Rel', 'Mod1 Amt', 'Mod2 Amt', 'Mod3 Amt', 'Mod4 Amt', 'Mod5 Amt', 'Mod6 Amt', 'Mod7 Amt',
  'Mod8 Amt', 'Mod9 Amt', 'Mod10 Amt', 'Mod11 Amt', 'Mod12 Amt', 'Mod13 Amt', 'Mod14 Amt', 'Mod15 Amt',
  'Mod16 Amt', 'Vintage',
];

export const LFO_SHAPES = ['Tri', 'Saw', 'RevSaw', 'Square', 'S&H'];
export const FX_TYPES = [
  'None', 'Stereo Delay', 'BBD', 'Tape Delay 1', 'Tape Delay 2', 'Chorus', 'Flanger', 'Phaser', 'High-pass',
  'Distortion', 'Ring Mod', 'Rotary', 'Lo-Fi',
];
export const ENV_ROUTING = ['E1 Filt / E2 Amp', 'E1 Aux / E2 Filt+Amp', 'E1 Aux / E2 Filt+Gate'];
export const ENV_REPEAT = ['Off', 'Env 1', 'Env 2', 'Env 1+2'];
export const GLIDE_MODES = ['Fixed Rate', 'Fixed Rate A', 'Fixed Time', 'Fixed Time A'];
export const OCTAVES = ['-2', '-1', '0', '+1', '+2'];
export const SYNC_RATES = Array.from({ length: 16 }, (_, i) => `Rate ${i}`);
export const UNISON_KEY = ['Low', 'High', 'Last'];
export const ARP_MODES = ['Up', 'Down', 'Up/Down', 'Random', 'Assign'];

const knob = (id: string, label: string, name: string, section: SectionId, offset: number, max: number,
  extra: Partial<Param> = {}): Param => ({ id, label, name, section, kind: 'knob', offset, min: 0, max, ...extra });
const toggle = (id: string, label: string, name: string, section: SectionId, offset: number, extra: Partial<Param> = {}): Param =>
  ({ id, label, name, section, kind: 'toggle', offset, min: 0, max: 1, ...extra });
const enumP = (id: string, label: string, name: string, section: SectionId, offset: number, labels: string[],
  extra: Partial<Param> = {}): Param => ({ id, label, name, section, kind: 'enum', offset, min: 0, max: labels.length - 1, labels, ...extra });

export const PARAMS: Param[] = [
  // Oscillators
  { id: 'osc1.octave', label: 'Octave', name: 'Osc 1 Octave', section: 'osc', kind: 'steps', offset: 0, min: 0, max: 4, labels: OCTAVES, nrpn: 8 },
  knob('osc1.fine', 'Pitch', 'Osc 1 Pitch', 'osc', 2, 1400, { offset2: 4, center: 700, nrpn: 9 }),
  knob('osc1.shape', 'Shape', 'Osc 1 Shape', 'osc', 6, 254, { nrpn: 10 }),
  { id: 'osc2.octave', label: 'Octave', name: 'Osc 2 Octave', section: 'osc', kind: 'steps', offset: 1, min: 0, max: 4, labels: OCTAVES, nrpn: 13 },
  knob('osc2.fine', 'Pitch', 'Osc 2 Pitch', 'osc', 3, 1400, { offset2: 5, center: 700, nrpn: 14 }),
  knob('osc2.shape', 'Shape', 'Osc 2 Shape', 'osc', 7, 254, { nrpn: 15 }),
  toggle('osc.sync', 'Sync 2>1', 'Osc Sync 2>1', 'osc', 12, { nrpn: 6 }),
  toggle('osc1.keyFollow', 'Key 1', 'Osc 1 Key Follow', 'osc', 10, { nrpn: 7, unsure: true, lockedByDefault: true }),
  toggle('osc2.keyFollow', 'Key 2', 'Osc 2 Key Follow', 'osc', 11, { nrpn: 12, unsure: true, lockedByDefault: true }),
  toggle('osc2.filterBypass', 'O2 Byp', 'Osc 2 Filter Bypass', 'osc', 182, { lockedByDefault: true }),
  // Mixer
  knob('mixer.osc1', 'Osc 1', 'Osc 1 Level', 'mixer', 23, 127, { nrpn: 36 }),
  knob('mixer.sub', 'Sub', 'Sub Osc Level', 'mixer', 25, 127, { nrpn: 38 }),
  knob('mixer.osc2', 'Osc 2', 'Osc 2 Level', 'mixer', 24, 127, { nrpn: 37 }),
  knob('mixer.noise', 'Noise', 'Noise (pink < > white)', 'mixer', 26, 127, { center: 64, nrpn: 39 }),
  toggle('osc.fm', 'FM 2>1', 'FM 2>1', 'mixer', 177, { nrpn: 11, unsure: true }),
  // Filter
  knob('filter.cutoff', 'Cutoff', 'Filter Cutoff', 'filter', 27, 1023, { offset2: 28, nrpn: 29 }),
  knob('filter.resonance', 'Resonance', 'Resonance', 'filter', 29, 255, { nrpn: 31 }),
  knob('filter.drive', 'Drive', 'Filter Drive', 'filter', 30, 127, { nrpn: 32 }),
  knob('filter.keyAmount', 'Key Amt', 'Filter Key Tracking', 'filter', 31, 127, { nrpn: 33 }),
  // Envelopes
  knob('env1.attack', 'Attack', 'Env 1 Attack', 'env', 89, 127, { nrpn: 42 }),
  knob('env1.decay', 'Decay', 'Env 1 Decay', 'env', 92, 127, { nrpn: 43 }),
  knob('env1.sustain', 'Sustain', 'Env 1 Sustain', 'env', 95, 127, { nrpn: 44 }),
  knob('env1.release', 'Release', 'Env 1 Release', 'env', 98, 127, { nrpn: 45 }),
  knob('env1.amount', 'Amount', 'Env 1 Amount', 'env', 83, 254, { center: 127, nrpn: 46 }),
  toggle('env1.velocity', 'Vel', 'Env 1 Velocity', 'env', 86, { nrpn: 47 }),
  knob('env2.attack', 'Attack', 'Env 2 Attack', 'env', 90, 127, { nrpn: 49 }),
  knob('env2.decay', 'Decay', 'Env 2 Decay', 'env', 93, 127, { nrpn: 50 }),
  knob('env2.sustain', 'Sustain', 'Env 2 Sustain', 'env', 96, 127, { nrpn: 51 }),
  knob('env2.release', 'Release', 'Env 2 Release', 'env', 99, 127, { nrpn: 52 }),
  knob('env2.amount', 'Amount', 'Env 2 Amount', 'env', 84, 127, { nrpn: 53, unsure: true }),
  toggle('env2.velocity', 'Vel', 'Env 2 Velocity', 'env', 87, { nrpn: 54 }),
  enumP('env.routing', 'Routing', 'Env Routing', 'env', 107, ENV_ROUTING, { nrpn: 55, lockedByDefault: true }),
  enumP('env1.auxDest', 'E1 Aux', 'Env 1 Aux Destination', 'env', 108, MOD_DESTS, { nrpn: 40 }),
  enumP('env.repeat', 'Repeat', 'Env Repeat', 'env', 181, ENV_REPEAT, { lockedByDefault: true }),
  // LFOs
  enumP('lfo1.shape', 'Shape', 'LFO 1 Shape', 'lfo', 67, LFO_SHAPES, { nrpn: 63 }),
  knob('lfo1.frequency', 'Freq', 'LFO 1 Frequency', 'lfo', 63, 255, { nrpn: 61 }),
  knob('lfo1.amount', 'Amount', 'LFO 1 Amount', 'lfo', 65, 254, { nrpn: 62, randomMax: 160 }),
  enumP('lfo1.destination', 'Dest', 'LFO 1 Destination', 'lfo', 71, MOD_DESTS),
  toggle('lfo1.sync', 'Sync', 'LFO 1 Clock Sync', 'lfo', 69, { nrpn: 64 }),
  enumP('lfo1.syncRate', 'Rate', 'LFO 1 Sync Rate', 'lfo', 73, SYNC_RATES, { nrpn: 65 }),
  toggle('lfo1.noteReset', 'Reset', 'LFO 1 Note Reset', 'lfo', 75, { nrpn: 66 }),
  knob('lfo1.slew', 'Slew', 'LFO 1 Slew', 'lfo', 77, 127),
  enumP('lfo2.shape', 'Shape', 'LFO 2 Shape', 'lfo', 68, LFO_SHAPES, { nrpn: 70 }),
  knob('lfo2.frequency', 'Freq', 'LFO 2 Frequency', 'lfo', 64, 255, { nrpn: 68 }),
  knob('lfo2.amount', 'Amount', 'LFO 2 Amount', 'lfo', 66, 254, { nrpn: 69, randomMax: 160 }),
  enumP('lfo2.destination', 'Dest', 'LFO 2 Destination', 'lfo', 72, MOD_DESTS),
  toggle('lfo2.sync', 'Sync', 'LFO 2 Clock Sync', 'lfo', 70, { nrpn: 71 }),
  enumP('lfo2.syncRate', 'Rate', 'LFO 2 Sync Rate', 'lfo', 74, SYNC_RATES, { nrpn: 72 }),
  toggle('lfo2.noteReset', 'Reset', 'LFO 2 Note Reset', 'lfo', 76, { nrpn: 73 }),
  knob('lfo2.slew', 'Slew', 'LFO 2 Slew', 'lfo', 78, 127),
  // Modulation matrix (16 slots)
  ...Array.from({ length: 16 }, (_, i) => [
    enumP(`mod${i + 1}.source`, `Src ${i + 1}`, `Mod ${i + 1} Source`, 'mod', 109 + i, MOD_SOURCES, { nrpn: 77 + i, lockedByDefault: i >= 4 }),
    knob(`mod${i + 1}.amount`, `Amt ${i + 1}`, `Mod ${i + 1} Amount`, 'mod', 125 + i, 254, { center: 127, nrpn: 93 + i, lockedByDefault: i >= 4 }),
    enumP(`mod${i + 1}.destination`, `Dst ${i + 1}`, `Mod ${i + 1} Destination`, 'mod', 157 + i, MOD_DESTS, { nrpn: 109 + i, lockedByDefault: i >= 4 }),
  ]).flat(),
  // Effect
  toggle('fx.on', 'On', 'Effect On', 'fx', 45, { nrpn: 16 }),
  enumP('fx.type', 'Type', 'Effect Type', 'fx', 46, FX_TYPES, { nrpn: 17, randomMin: 1 }),
  knob('fx.time', 'Time', 'Effect Time', 'fx', 48, 255, { nrpn: 18 }),
  knob('fx.mix', 'Depth/Mix', 'Effect Depth / Mix', 'fx', 47, 127, { nrpn: 19 }),
  knob('fx.misc', 'Fbk/Misc', 'Effect Feedback / Misc', 'fx', 49, 255, { nrpn: 20 }),
  toggle('fx.sync', 'Clk Sync', 'Effect Clock Sync', 'fx', 50, { nrpn: 21 }),
  enumP('fx.syncRate', 'Rate', 'Effect Sync Rate', 'fx', 51, Array.from({ length: 11 }, (_, i) => `Rate ${i}`), { nrpn: 22 }),
  // Reverb
  toggle('reverb.on', 'On', 'Reverb On', 'reverb', 54, { nrpn: 23 }),
  knob('reverb.mix', 'Mix', 'Reverb Mix', 'reverb', 56, 127, { nrpn: 24 }),
  knob('reverb.size', 'Damping', 'Reverb Damping (Size)', 'reverb', 57, 255, { nrpn: 25 }),
  knob('reverb.predelay', 'Predelay', 'Reverb Pre-delay', 'reverb', 58, 255, { nrpn: 26 }),
  knob('reverb.decay', 'Decay', 'Reverb Decay', 'reverb', 59, 255, { nrpn: 27 }),
  knob('reverb.tone', 'Tone', 'Reverb Tone', 'reverb', 60, 255, { nrpn: 28 }),
  // Character / glide
  knob('character.overdrive', 'Overdrive', 'Overdrive', 'character', 44, 127, { nrpn: 35, randomMax: 90 }),
  knob('character.vintage', 'Vintage', 'Vintage', 'character', 43, 127, { nrpn: 34 }),
  toggle('glide.on', 'Glide', 'Glide On', 'character', 20, { nrpn: 4, lockedByDefault: true }),
  knob('osc1.glideRate', 'Glide 1', 'Osc 1 Glide Rate', 'character', 8, 127, { nrpn: 2 }),
  knob('osc2.glideRate', 'Glide 2', 'Osc 2 Glide Rate', 'character', 9, 127, { nrpn: 3 }),
  enumP('glide.mode', 'Mode', 'Glide Mode', 'character', 19, GLIDE_MODES, { nrpn: 5 }),
  // Unison
  toggle('unison.on', 'Unison', 'Unison On', 'unison', 35, { nrpn: 56, lockedByDefault: true }),
  knob('unison.voices', 'Voices', 'Unison Voice Count', 'unison', 36, 5, { nrpn: 57, lockedByDefault: true }),
  knob('unison.detune', 'Detune', 'Unison Detune', 'unison', 37, 7, { nrpn: 58 }),
  enumP('unison.keyMode', 'Key Mode', 'Unison Key Mode', 'unison', 174, UNISON_KEY, { nrpn: 59, lockedByDefault: true }),
  // Clock / arp (locked by default: performance settings)
  knob('clock.bpm', 'BPM', 'BPM', 'arp', 173, 250, { min: 30, lockedByDefault: true }),
  enumP('clock.divide', 'Clk Div', 'Clock Divide', 'arp', 222, ['1/2', '1/4', '1/8', '1/8 sw', '1/8T', '1/16', '1/16 sw', '1/16T'], { lockedByDefault: true, unsure: true }),
  toggle('arp.on', 'Arp', 'Arp On', 'arp', 218, { lockedByDefault: true }),
  enumP('arp.mode', 'Mode', 'Arp Mode', 'arp', 219, ARP_MODES, { lockedByDefault: true }),
  enumP('arp.range', 'Octaves', 'Arp Octaves', 'arp', 220, ['1', '2', '3'], { lockedByDefault: true }),
  enumP('arp.repeats', 'Repeats', 'Arp Repeats', 'arp', 221, ['0', '1', '2', '3'], { lockedByDefault: true }),
  // Program
  knob('program.volume', 'Volume', 'Program Volume', 'program', 34, 127, { nrpn: 1, lockedByDefault: true }),
  knob('bend.up', 'Bend +', 'Pitch Bend Up', 'program', 21, 12, { nrpn: 75, lockedByDefault: true }),
  knob('bend.down', 'Bend -', 'Pitch Bend Down', 'program', 22, 24, { nrpn: 76, lockedByDefault: true }),
  toggle('keyboard.lowSplit2', '-2 oct', 'Low Split -2 Oct', 'program', 230, { lockedByDefault: true }),
  toggle('keyboard.lowSplit1', '-1 oct', 'Low Split -1 Oct', 'program', 228, { lockedByDefault: true }),
];

export const PARAM_BY_ID: Record<string, Param> = Object.fromEntries(PARAMS.map(p => [p.id, p]));

export function getValue(data: Uint8Array, p: Param): number {
  const v = p.offset2 !== undefined ? data[p.offset] | (data[p.offset2] << 8) : data[p.offset];
  return v;
}

export function setValue(data: Uint8Array, p: Param, value: number) {
  const v = Math.max(p.min, Math.min(p.max, Math.round(value)));
  if (p.offset2 !== undefined) {
    data[p.offset] = v & 0xff;
    data[p.offset2] = (v >> 8) & 0xff;
  } else data[p.offset] = v & 0xff;
}

export function formatValue(p: Param, v: number): string {
  if (p.labels) return p.labels[v] ?? String(v);
  if (p.kind === 'toggle') return v ? 'On' : 'Off';
  if (p.id.endsWith('.fine')) {
    const semis = (v - 700) / 100;
    return `${semis >= 0 ? '+' : ''}${semis.toFixed(2)} st`;
  }
  if (p.center !== undefined) return `${v - p.center >= 0 ? '+' : ''}${v - p.center}`;
  return String(v);
}

/** A neutral starting patch, for when no synth is connected. */
export function initPatch(): Uint8Array {
  const d = new Uint8Array(4102);
  const set = (id: string, v: number) => setValue(d, PARAM_BY_ID[id], v);
  set('osc1.octave', 2); set('osc2.octave', 2); set('osc1.fine', 700); set('osc2.fine', 700);
  set('osc1.shape', 127); set('osc2.shape', 127); set('osc1.keyFollow', 1); set('osc2.keyFollow', 1);
  set('mixer.osc1', 127); set('mixer.noise', 64); set('filter.cutoff', 1023);
  set('env1.amount', 127); set('env1.sustain', 127); set('env2.sustain', 127); set('env2.amount', 127);
  set('env1.release', 20); set('env2.release', 20);
  set('lfo1.frequency', 100); set('lfo2.frequency', 100);
  for (let i = 1; i <= 16; i++) set(`mod${i}.amount`, 127);
  set('fx.type', 1); set('reverb.size', 128); set('reverb.decay', 128); set('reverb.tone', 128);
  set('program.volume', 100); set('clock.bpm', 120); set('bend.up', 2); set('bend.down', 2);
  set('unison.detune', 2);
  for (let i = 0; i < 5; i++) d[38 + i] = 127; // empty chord memory
  d[229] = 19; // split note default
  d[231] = 16; // sequence length
  for (let i = 0; i < 20; i++) d[195 + i] = ' '.charCodeAt(0);
  'Init Program'.split('').forEach((c, i) => (d[195 + i] = c.charCodeAt(0)));
  return d;
}

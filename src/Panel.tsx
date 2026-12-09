import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Control, type ClickMode } from './Controls';
import { FX_TYPES, ARP_MODES, PARAMS, PARAM_BY_ID, type SectionId, getValue, formatValue } from './take5/params';

// Positions are measured from Sequential's top-panel photo of the Take 5 (3030 px wide image).
// Panel frame in photo pixels: x 182..2860, y 160..874.
const X0 = 182, Y0 = 160, PW = 2678, PH = 714;

interface PanelProps {
  data: Uint8Array;
  original: Uint8Array | null;
  locked: Set<string>;
  flashing: Set<string>;
  clickMode: ClickMode;
  onSet: (id: string, v: number) => void;
  onRandomParam: (id: string) => void;
  onToggleLock: (id: string) => void;
  onToggleSectionLock: (section: SectionId, ids?: string[]) => void;
  onRandomSection: (section: SectionId, ids?: string[]) => void;
  display: { slot: string; name: string; bankChar: string; program: number | null; dirty: boolean; factory: boolean };
  onSelectProgram: (program: number) => void;
  onNextBank: () => void;
  onToggleFactory: () => void;
  onWrite: () => void;
  onCompare: (on: boolean) => void;
}

const ORANGE = '#f0782d';

const LFO_GLYPHS = [
  'M0,6 L3,0 L6,6 L9,0 L12,6', // triangle
  'M0,6 L5,0 L5,6 L10,0 L10,6', // saw
  'M0,0 L5,6 L5,0 L10,6 L10,0', // reverse saw
  'M0,6 L0,0 L4,0 L4,6 L8,6 L8,0 L12,0', // square
  '', // S&H (text)
];

export function Panel(props: PanelProps) {
  const { data, original, locked, flashing, clickMode } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [S, setS] = useState(0.55);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setS(Math.max(0.42, Math.min(0.8, (el.clientWidth - 4) / PW))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pos = (x: number, y: number): CSSProperties => ({ left: (x - X0) * S, top: (y - Y0) * S });
  const v = (id: string) => getValue(data, PARAM_BY_ID[id]);
  const editable = clickMode === 'edit';
  const BTN = 26 * S;

  /** Place a control so the knob/button centre sits on (x, y) of the photo. */
  const ctl = (id: string, x: number, y: number, o: { d?: number; label?: string; accent?: string; encoder?: boolean; as?: 'knob' | 'button' } = {}) => {
    const p = PARAM_BY_ID[id];
    const isKnob = o.as === 'knob' || (o.as !== 'button' && p.kind === 'knob');
    const size = (o.d ?? 60) * S;
    const pad = o.accent ? 12 : o.encoder ? 2 : 7;
    const half = isKnob ? size / 2 + pad : BTN / 2;
    const val = getValue(data, p);
    return (
      <div key={id} className="abs" style={{ ...pos(x, y), transform: `translate(-50%, ${-half}px)` }}>
        <Control p={p} value={val} locked={locked.has(id)} flash={flashing.has(id)}
          changed={!!original && getValue(original, p) !== val} clickMode={clickMode}
          size={size} label={o.label} accent={o.accent} encoder={o.encoder} as={isKnob ? 'knob' : 'button'}
          onSet={x2 => props.onSet(id, x2)} onRandom={() => props.onRandomParam(id)} onToggleLock={() => props.onToggleLock(id)} />
      </div>
    );
  };

  /** Hardware button that is not part of a program (some are wired to app functions). */
  const hw = (x: number, y: number, label: string, o: { lit?: boolean; onClick?: () => void; onDown?: () => void; onUp?: () => void; title?: string } = {}) => (
    <div className="abs" style={{ ...pos(x, y), transform: `translate(-50%, ${-BTN / 2}px)` }} key={`hw${x},${y}`}>
      <div className="ctl toggle">
        <button className={`hw-btn ${o.lit ? 'lit' : ''} ${o.onClick || o.onDown ? '' : 'deco'}`} title={o.title ?? label}
          onClick={o.onClick} onPointerDown={o.onDown} onPointerUp={o.onUp} onPointerLeave={o.onUp} />
        {label && <div className="silk">{label}</div>}
      </div>
    </div>
  );

  const text = (x: number, y: number, t: ReactNode, cls = 'title', extra: CSSProperties = {}) => (
    <div className={`abs txt ${cls}`} style={{ ...pos(x, y), ...extra }}>{t}</div>
  );

  /** Clickable section title: randomizes the section; lock badge next to it. */
  const title = (x: number, y: number, t: string, ids: string[], big = false) => {
    const allLocked = ids.every(i => locked.has(i));
    return (
      <div className={`abs txt sec-t ${big ? 'big' : 'title'}`} style={pos(x, y)}>
        <button className="sec-title" title="Click: randomize this section" onClick={() => props.onRandomSection('osc', ids)}>{t}</button>
        <button className={`lock sec-lock ${allLocked ? 'on' : ''}`} title="Lock / unlock this section"
          onClick={() => props.onToggleSectionLock('osc', ids)}>{allLocked ? '🔒' : '🔓'}</button>
      </div>
    );
  };

  const led = (x: number, y: number, lit: boolean, key: string, onClick?: () => void, amber = false) => (
    <span key={key} className={`abs pled ${lit ? 'lit' : ''} ${amber ? 'amber' : ''} ${onClick && editable ? 'clickable' : ''}`}
      style={{ ...pos(x, y), width: 11 * S + 3, height: 11 * S + 3 }} onClick={editable ? onClick : undefined} />
  );

  const vline = (x: number, y1: number, y2: number) => (
    <div className="abs vline" style={{ left: (x - X0) * S, top: (y1 - Y0) * S, height: (y2 - y1) * S }} key={`v${x}`} />
  );

  // ---------- composite indicators ----------
  const lfoLeds = (n: 1 | 2, x: number) => {
    const shape = v(`lfo${n}.shape`);
    return [0, 1, 2, 3, 4].map(i => (
      <span key={`lfo${n}-${i}`}>
        {LFO_GLYPHS[i]
          ? <svg className="abs glyph-s" style={{ ...pos(x - 34, 257 + i * 25), width: 14 * S + 6, height: 8 * S + 4 }} viewBox="-1 -1 14 8"><path d={LFO_GLYPHS[i]} /></svg>
          : text(x - 34, 257 + i * 25, 'S&H', 'tiny c')}
        {led(x, 257 + i * 25, shape === i, `l${n}${i}`, () => props.onSet(`lfo${n}.shape`, i))}
      </span>
    ));
  };

  const octaveLeds = (n: 1 | 2, cx: number, cy: number) => {
    const val = v(`osc${n}.octave`);
    const angles = [-112, -52, 0, 52, 112];
    return angles.map((deg, i) => {
      const a = (deg - 90) * Math.PI / 180;
      const lx = cx + Math.cos(a) * 44, ly = cy + Math.sin(a) * 44;
      const tx = cx + Math.cos(a) * 64, ty = cy + Math.sin(a) * 64;
      return (
        <span key={`o${n}${i}`}>
          {led(lx, ly, val === i, `ol${n}${i}`, () => props.onSet(`osc${n}.octave`, i), i === val)}
          {text(tx, ty, ['−2', '−1', '0', '+1', '+2'][i], 'tiny c')}
        </span>
      );
    });
  };

  const arpLeds = (id: string, x: number, ys: number[], mapping: (val: number) => number | null) => {
    const lit = mapping(v(id));
    return ys.map((y, i) => (
      <span key={`${id}${i}`}>
        {text(x - 18, y, String(3 - i), 'tiny c')}
        {led(x, y, lit === 3 - i, `${id}l${i}`, undefined, lit === 3 - i)}
      </span>
    ));
  };

  const routing = v('env.routing');
  const envLeds = [
    { y: 496, label: 'Filter', lit: routing === 0 },
    { y: 521, label: 'Aux', lit: routing !== 0 },
    { y: 617, label: 'Amp', lit: routing === 0 },
    { y: 641, label: 'Filter+Amp', lit: routing === 1 },
    { y: 665, label: 'Filter+Gate', lit: routing === 2 },
  ];

  const progXs = [1535, 1602, 1668, 1733, 1812, 1878, 1945, 2011, 2089, 2153, 2220, 2285, 2363, 2429, 2495, 2560];
  const sec = (s: SectionId) => PARAMS.filter(p => p.section === s).map(p => p.id);
  const lfoIds = (n: number) => ['shape', 'frequency', 'amount', 'destination', 'sync'].map(k => `lfo${n}.${k}`);
  const voiceBlock = (x1: number, x2: number) => (
    <div className="abs voice-block" style={{ left: (x1 - X0) * S, top: (443 - Y0) * S, width: (x2 - x1) * S, height: (737 - 443) * S }} key={`vb${x1}`} />
  );
  const knob = (x: number, y: number, label: string, onClick?: () => void) => (
    <span key={`dk${x}`}>
      <div className="abs" style={{ ...pos(x, y), transform: 'translate(-50%,-50%)' }}>
        <svg width={58 * S} height={58 * S} viewBox="0 0 60 60" className={`deco-knob ${onClick ? 'live' : ''}`} onClick={onClick}>
          <circle cx="30" cy="30" r="28" className="body" /><circle cx="30" cy="30" r="18" className="cap" />
        </svg>
      </div>
      {text(x, y + 42, label, 'tiny c')}
    </span>
  );

  return (
    <div ref={wrapRef} className="plate-wrap">
      <div className="plate-abs" style={{ width: PW * S, height: PH * S, fontSize: Math.max(8, 15 * S) }}>
        {/* voice section blocks (lighter grey) */}
        {voiceBlock(793, 1262)}{voiceBlock(1275, 1550)}{voiceBlock(1563, 1931)}{voiceBlock(1945, 2824)}

        {/* dividers in the top row */}
        {vline(336, 180, 425)}{vline(668, 180, 425)}{vline(1001, 180, 425)}{vline(1122, 180, 425)}
        {vline(1540, 180, 425)}{vline(1781, 180, 425)}{vline(2028, 180, 425)}{vline(2150, 180, 425)}

        {/* ---- far left: volume / overdrive ---- */}
        {ctl('program.volume', 252, 243, { label: 'Volume' })}
        {ctl('character.overdrive', 252, 365, { label: 'Overdrive' })}

        {/* ---- LFO 1 / LFO 2 ---- */}
        {title(508, 188, 'LFO 1: GLOBAL', lfoIds(1))}
        {lfoLeds(1, 396)}
        {ctl('lfo1.frequency', 467, 243, { label: 'Frequency' })}
        {ctl('lfo1.amount', 592, 243, { label: 'Amount' })}
        {ctl('lfo1.shape', 451, 374, { as: 'button', label: 'Shape' })}
        {ctl('lfo1.sync', 529, 374, { label: 'Clk Sync' })}
        {ctl('lfo1.destination', 607, 374, { as: 'button', label: 'Dest' })}

        {title(839, 188, 'LFO 2: PER VOICE', lfoIds(2))}
        {lfoLeds(2, 729)}
        {ctl('lfo2.frequency', 800, 243, { label: 'Frequency' })}
        {ctl('lfo2.amount', 922, 243, { label: 'Amount' })}
        {ctl('lfo2.shape', 784, 374, { as: 'button', label: 'Shape' })}
        {ctl('lfo2.sync', 862, 374, { label: 'Clk Sync' })}
        {ctl('lfo2.destination', 940, 374, { as: 'button', label: 'Dest' })}

        {/* ---- MOD ---- */}
        {text(1061, 188, 'MOD')}
        {hw(1061, 252, 'Src Assign', { onClick: () => document.getElementById('mod-matrix')?.scrollIntoView({ behavior: 'smooth' }), title: 'Jump to the modulation matrix' })}
        {hw(1061, 375, 'Dest Assign', { onClick: () => document.getElementById('mod-matrix')?.scrollIntoView({ behavior: 'smooth' }), title: 'Jump to the modulation matrix' })}

        {/* ---- SETTINGS / display / MEMORY ---- */}
        {text(1186, 188, 'SETTINGS')}
        {text(1474, 188, 'MEMORY')}
        {hw(1188, 225, 'global')}
        {hw(1188, 307, 'program')}
        {hw(1475, 225, 'compare', { onDown: () => props.onCompare(true), onUp: () => props.onCompare(false), title: 'Hold to hear the stored version of this preset' })}
        {hw(1475, 307, 'write', { onClick: props.onWrite, title: 'Write this preset to its slot on the synth', lit: props.display.dirty })}
        <div className="abs oled2" style={{ left: (1250 - X0) * S, top: (220 - Y0) * S, width: 163 * S, height: 87 * S, fontSize: Math.max(7, 15 * S) }}>
          <div className="o-row"><span>{v('clock.bpm')}</span><span>{props.display.slot}</span><span>{formatValue(PARAM_BY_ID['clock.divide'], v('clock.divide'))}</span></div>
          <div className="o-name" style={{ fontSize: Math.max(9, 21 * S) }}>{props.display.name || '—'}</div>
          <div className="o-row bottom"><span>{ARP_MODES[v('arp.mode')] ?? ''}</span><span>{FX_TYPES[v('fx.type')] ?? ''}</span></div>
        </div>
        {text(1262, 208, 'bpm', 'tiny c')}{text(1400, 208, 'clk div', 'tiny c')}
        {text(1262, 320, 'arp', 'tiny c')}{text(1400, 320, 'effect', 'tiny c')}
        {knob(1252, 378, 'select', () => props.onSelectProgram(((props.display.program ?? -1) + 1) % 16))}
        {knob(1407, 378, 'value')}

        {/* ---- CLOCK ---- */}
        {title(1660, 188, 'CLOCK', ['clock.bpm', 'clock.divide'])}
        {ctl('clock.bpm', 1600, 243, { label: 'BPM', encoder: true })}
        {ctl('clock.divide', 1722, 243, { as: 'knob', label: 'Clk Divide', encoder: true })}
        {hw(1662, 375, 'Tap Tempo')}

        {/* ---- ARPEGGIATOR ---- */}
        {title(1905, 188, 'ARPEGGIATOR', ['arp.on', 'arp.mode', 'arp.range', 'arp.repeats'])}
        {ctl('arp.on', 1842, 256, { label: 'On' })}
        {arpLeds('arp.range', 1920, [225, 250, 274], val => val + 1)}
        {ctl('arp.range', 1968, 243, { as: 'knob', label: 'Octave', encoder: true })}
        {ctl('arp.mode', 1845, 365, { as: 'knob', label: 'Mode', encoder: true })}
        {arpLeds('arp.repeats', 1920, [346, 370, 394], val => (val > 0 ? val : null))}
        {ctl('arp.repeats', 1968, 365, { as: 'knob', label: 'Repeat', encoder: true })}

        {/* ---- STEP SEQ ---- */}
        {text(2088, 188, 'STEP SEQ')}
        {hw(2089, 256, 'Record')}
        {hw(2089, 375, 'Play')}

        {/* ---- EFFECT / REVERB ---- */}
        {title(2476, 191, 'EFFECT', sec('fx'))}
        {ctl('fx.on', 2201, 256, { label: 'On' })}
        {ctl('fx.type', 2303, 243, { as: 'knob', label: 'Type', encoder: true, d: 62 })}
        {ctl('fx.time', 2418, 243, { label: 'Time' })}
        {ctl('fx.mix', 2546, 243, { label: 'Depth/Mix' })}
        {ctl('fx.misc', 2668, 243, { label: 'Fback/Misc' })}
        {ctl('fx.sync', 2779, 256, { label: 'Clk Sync' })}
        <div className="abs hline" style={{ left: (2200 - X0) * S, top: (320 - Y0) * S, width: 600 * S }} />
        {title(2476, 320, 'REVERB', sec('reverb'))}
        {ctl('reverb.on', 2201, 375, { label: 'On' })}
        {ctl('reverb.mix', 2303, 365, { label: 'Mix' })}
        {text(2258, 392, 'dry', 'tiny c')}{text(2350, 392, 'wet', 'tiny c')}
        {ctl('reverb.size', 2418, 365, { label: 'Damping' })}
        {ctl('reverb.predelay', 2540, 365, { label: 'Predelay' })}
        {ctl('reverb.decay', 2665, 365, { label: 'Decay' })}
        {ctl('reverb.tone', 2783, 365, { label: 'Tone' })}
        {text(2738, 392, 'lpf', 'tiny c')}{text(2830, 392, 'hpf', 'tiny c')}

        {/* ---- bottom left: wheels, glide, vintage, unison, transpose ---- */}
        {text(293, 498, 'PITCH', 'small c')}{text(437, 498, 'MOD', 'small c')}
        <div className="abs wheel" style={{ left: (261 - X0) * S, top: (516 - Y0) * S, width: 64 * S, height: 262 * S }} />
        <div className="abs wheel" style={{ left: (405 - X0) * S, top: (516 - Y0) * S, width: 64 * S, height: 262 * S }} />
        {ctl('osc1.glideRate', 572, 506, { label: 'Glide Rate' })}
        {ctl('character.vintage', 707, 506, { label: 'Vintage' })}
        {ctl('glide.on', 572, 627, { label: 'Glide' })}
        {ctl('unison.on', 707, 627, { label: 'Unison' })}
        {[570, 603, 636, 670, 703].map((x, i) => <span key={`tr${i}`}>{led(x, 723, i === 2, `tr${i}`, undefined, i === 2)}{text(x, 742, ['−2', '−1', '0', '+1', '+2'][i], 'tiny c')}</span>)}
        {hw(570, 772, 'down')}{hw(703, 772, 'up')}
        {text(636, 843, 'TRANSPOSE', 'small c')}
        {text(214, 823, 'TAKE 5', 'logo')}

        {/* ---- OSCILLATORS ---- */}
        {text(814, 509, 'OSC 1', 'vert')}{text(814, 628, 'OSC 2', 'vert')}
        {octaveLeds(1, 887, 509)}
        {ctl('osc1.octave', 887, 509, { as: 'knob', label: 'Octave', encoder: true, d: 56 })}
        {ctl('osc1.fine', 1020, 509, { label: 'Pitch' })}
        {ctl('osc1.shape', 1192, 509, { label: 'Shape' })}
        {octaveLeds(2, 887, 628)}
        {ctl('osc2.octave', 887, 628, { as: 'knob', label: 'Octave', encoder: true, d: 56 })}
        {ctl('osc2.fine', 1020, 628, { label: 'Pitch' })}
        {ctl('osc2.shape', 1192, 628, { label: 'Shape' })}
        {ctl('osc.sync', 1107, 569, { label: 'Sync 2→1' })}
        {title(1028, 714, 'OSCILLATORS', ['osc1.octave', 'osc1.fine', 'osc1.shape', 'osc2.octave', 'osc2.fine', 'osc2.shape', 'osc.sync'], true)}

        {/* ---- MIXER ---- */}
        {ctl('mixer.osc1', 1346, 509, { label: 'Osc 1' })}
        {ctl('osc.fm', 1412, 569, { label: '' })}
        {text(1413, 616, 'FM 2→1', 'tiny c')}
        {ctl('mixer.sub', 1479, 509, { label: 'Osc 1 Sub' })}
        {ctl('mixer.osc2', 1346, 631, { label: 'Osc 2' })}
        {ctl('mixer.noise', 1481, 631, { label: 'Noise' })}
        {text(1440, 668, 'pink', 'tiny c')}{text(1524, 668, 'white', 'tiny c')}
        {title(1412, 714, 'MIXER', sec('mixer'), true)}

        {/* ---- FILTER ---- */}
        {ctl('filter.resonance', 1636, 509, { label: 'Resonance' })}
        {ctl('filter.drive', 1636, 631, { label: 'Drive' })}
        {ctl('filter.cutoff', 1797, 573, { label: 'Cutoff', d: 150, accent: ORANGE })}
        {title(1749, 714, 'FILTER', ['filter.cutoff', 'filter.resonance', 'filter.drive'], true)}

        {/* ---- ENVELOPES ---- */}
        {text(2025, 475, 'ENV 1', 'small left')}{text(2025, 595, 'ENV 2', 'small left')}
        <div className="abs env-bracket" style={{ left: (1985 - X0) * S, top: (475 - Y0) * S, height: (705 - 475) * S, width: 10 * S }} />
        {envLeds.map((e, i) => <span key={`er${i}`}>{led(2009, e.y, e.lit, `er${i}`, undefined, e.lit)}{text(2024, e.y, e.label, 'tiny left')}</span>)}
        {ctl('env.routing', 1979, 704, { as: 'button', label: '' })}
        {text(2003, 705, 'ENV ROUTING', 'tiny left')}
        {(['attack', 'decay', 'sustain', 'release', 'amount'] as const).map((k, i) => (
          <span key={k}>
            {ctl(`env1.${k}`, [2151, 2284, 2416, 2549, 2677][i], 513, { label: k })}
            {ctl(`env2.${k}`, [2151, 2284, 2416, 2549, 2677][i], 633, { label: k })}
          </span>
        ))}
        {ctl('env1.velocity', 2767, 522, { label: 'Velocity' })}
        {ctl('env2.velocity', 2767, 641, { label: 'Velocity' })}
        {title(2409, 714, 'ENVELOPES', ['env1.attack', 'env1.decay', 'env1.sustain', 'env1.release', 'env1.amount', 'env1.velocity', 'env2.attack', 'env2.decay', 'env2.sustain', 'env2.release', 'env2.amount', 'env2.velocity', 'env.routing'], true)}

        {/* ---- bottom row: low split, hold, factory, bank, programs, preset ---- */}
        {ctl('keyboard.lowSplit2', 837, 772, { label: '−2 oct' })}
        {ctl('keyboard.lowSplit1', 949, 772, { label: '−1 oct' })}
        {text(892, 843, 'LOW SPLIT', 'small c')}
        {hw(1081, 772, 'Hold')}
        {hw(1215, 772, 'Factory', { lit: props.display.factory, onClick: props.onToggleFactory, title: 'Switch between user and factory banks' })}
        {hw(1348, 772, 'Bank', { onClick: props.onNextBank, title: 'Next bank' })}
        <div className="abs seg7" style={{ left: (1394 - X0) * S, top: (752 - Y0) * S, width: 102 * S, height: 42 * S, fontSize: 32 * S }}>
          {props.display.bankChar}{props.display.program !== null ? String(props.display.program + 1).padStart(2, '0') : '--'}
        </div>
        {progXs.map((x, i) => (
          <div key={`p${i}`} className="abs" style={{ ...pos(x, 772), transform: `translate(-50%, ${-BTN / 2}px)` }}>
            <div className="ctl toggle">
              <button className={`hw-btn ${props.display.program === i ? 'lit' : ''}`} onClick={() => props.onSelectProgram(i)} title={`Program ${i + 1}`} />
              <div className={`silk pnum ${i < 8 ? 'circ' : ''}`}>{i + 1}</div>
            </div>
          </div>
        ))}
        <div className="abs hline" style={{ left: (1530 - X0) * S, top: (843 - Y0) * S, width: 1040 * S }} />
        {text(2047, 843, 'PROGRAM SELECT', 'small c bg')}
        {hw(2724, 772, 'Preset', { lit: true })}
      </div>
    </div>
  );
}

// ---------- parameters that live in the synth's menus ----------

interface MenuProps {
  data: Uint8Array;
  original: Uint8Array | null;
  locked: Set<string>;
  flashing: Set<string>;
  clickMode: ClickMode;
  onSet: (id: string, v: number) => void;
  onRandomParam: (id: string) => void;
  onToggleLock: (id: string) => void;
  onToggleSectionLock: (section: SectionId, ids?: string[]) => void;
  onRandomSection: (section: SectionId, ids?: string[]) => void;
}

function Card({ id, ids, title, children, locked, onToggleSectionLock, onRandomSection, domId }:
  { id: SectionId; ids: string[]; title: string; children: ReactNode; locked: Set<string>; domId?: string;
    onToggleSectionLock: MenuProps['onToggleSectionLock']; onRandomSection: MenuProps['onRandomSection'] }) {
  const allLocked = ids.every(x => locked.has(x));
  return (
    <section className="sec dark" id={domId}>
      <div className="sec-head">
        <button className="sec-title" title="Click: randomize these" onClick={() => onRandomSection(id, ids)}>{title}</button>
        <button className={`lock sec-lock ${allLocked ? 'on' : ''}`} onClick={() => onToggleSectionLock(id, ids)}>{allLocked ? '🔒' : '🔓'}</button>
      </div>
      <div className="sec-body">{children}</div>
    </section>
  );
}

export function MenuParams(props: MenuProps) {
  const { data, original, locked, flashing, clickMode } = props;
  const c = (id: string, o: { size?: number; label?: string; wide?: boolean } = {}) => {
    const p = PARAM_BY_ID[id];
    const val = getValue(data, p);
    return (
      <Control key={id} p={p} value={val} locked={locked.has(id)} flash={flashing.has(id)}
        changed={!!original && getValue(original, p) !== val} clickMode={clickMode}
        size={o.size ?? 30} label={o.label ?? p.name} wide={o.wide}
        onSet={x => props.onSet(id, x)} onRandom={() => props.onRandomParam(id)} onToggleLock={() => props.onToggleLock(id)} />
    );
  };
  const sp = { locked, onToggleSectionLock: props.onToggleSectionLock, onRandomSection: props.onRandomSection };
  const modIds = Array.from({ length: 16 }, (_, i) => [`mod${i + 1}.source`, `mod${i + 1}.amount`, `mod${i + 1}.destination`]).flat();
  const groups: { id: SectionId; title: string; ids: string[] }[] = [
    { id: 'lfo', title: 'LFO', ids: ['lfo1.syncRate', 'lfo1.noteReset', 'lfo1.slew', 'lfo2.syncRate', 'lfo2.noteReset', 'lfo2.slew'] },
    { id: 'osc', title: 'Voice', ids: ['osc1.keyFollow', 'osc2.keyFollow', 'osc2.filterBypass', 'filter.keyAmount', 'osc2.glideRate', 'glide.mode'] },
    { id: 'unison', title: 'Unison / Env', ids: ['unison.voices', 'unison.detune', 'unison.keyMode', 'env1.auxDest', 'env.repeat'] },
    { id: 'program', title: 'Program', ids: ['fx.syncRate', 'bend.up', 'bend.down'] },
  ];
  return (
    <div className="menu-params">
      <div className="menu-title">Menu parameters <span>(on the synth these are set from the display)</span></div>
      <div className="strip upper">
        {groups.map(g => (
          <Card key={g.title} {...sp} id={g.id} ids={g.ids} title={g.title}>
            <div className="row wrap">{g.ids.map(id => c(id, { wide: id === 'env1.auxDest' }))}</div>
          </Card>
        ))}
      </div>
      <div className="strip matrix">
        <Card {...sp} id="mod" ids={modIds} title="Modulation matrix (16 slots)" domId="mod-matrix">
          <div className="mod-grid">
            {Array.from({ length: 16 }, (_, i) => i + 1).map(i => (
              <div className="mod-slot" key={i}>
                <span className="row-num">{i}</span>
                {c(`mod${i}.source`, { label: 'Source' })}
                {c(`mod${i}.amount`, { size: 30, label: 'Amount' })}
                {c(`mod${i}.destination`, { label: 'Dest', wide: true })}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

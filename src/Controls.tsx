import { useRef } from 'react';
import { type Param, formatValue } from './take5/params';

export type ClickMode = 'random' | 'edit';

export interface ControlProps {
  p: Param;
  value: number;
  locked: boolean;
  changed: boolean; // differs from the stored original
  flash: boolean; // just randomized
  clickMode: ClickMode;
  size?: number;
  accent?: string;
  label?: string;
  encoder?: boolean; // endless encoder look: no printed ticks
  as?: 'knob' | 'button';
  onSet: (v: number) => void;
  onRandom: () => void;
  onToggleLock: () => void;
}

function LockBadge({ locked, onToggle }: { locked: boolean; onToggle: () => void }) {
  return (
    <button
      className={`lock ${locked ? 'on' : ''}`}
      title={locked ? 'Locked: skipped by Randomize (click to unlock)' : 'Click to lock from randomizing'}
      onClick={e => { e.stopPropagation(); onToggle(); }}
    >
      {locked ? '🔒' : '🔓'}
    </button>
  );
}

const polar = (cx: number, cy: number, r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  const sweep = a1 > a0 ? 1 : 0;
  return `M${x0},${y0} A${r},${r} 0 ${large} ${sweep} ${x1},${y1}`;
}

/** Shared pointer logic: drag vertically to change; a click without movement randomizes (or edits). */
function useDrag(p: Param, value: number, onSet: (v: number) => void, onClick: (e: React.PointerEvent) => void) {
  const st = useRef<{ y: number; v: number; moved: boolean } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      (e.target as Element).setPointerCapture(e.pointerId);
      st.current = { y: e.clientY, v: value, moved: false };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = st.current;
      if (!s) return;
      const dy = s.y - e.clientY;
      if (Math.abs(dy) > 3) s.moved = true;
      if (!s.moved) return;
      const range = p.max - p.min;
      const pxForFull = e.shiftKey ? 800 : 180;
      onSet(Math.round(s.v + (dy / pxForFull) * range));
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = st.current;
      st.current = null;
      if (s && !s.moved) onClick(e);
    },
    onWheel: (e: React.WheelEvent) => {
      const step = Math.max(1, Math.round((p.max - p.min) / (e.shiftKey ? 400 : 64)));
      onSet(value + (e.deltaY < 0 ? step : -step));
    },
  };
}

const SHAPE_GLYPHS = [
  // sine, saw, wide pulse, narrow pulse — at the four corners, like the printed legend
  'M0,4 C2,-2 4,-2 6,4 C8,10 10,10 12,4',
  'M0,8 L8,0 L8,8 L12,4',
  'M0,8 L0,1 L6,1 L6,8 L12,8 L12,1',
  'M0,8 L0,1 L3,1 L3,8 L12,8 L12,1',
];

export function Knob(props: ControlProps) {
  const { p, value, locked, changed, flash, size = 40, accent, clickMode, onSet, onRandom, onToggleLock } = props;
  const drag = useDrag(p, value, onSet, () => clickMode === 'random' ? onRandom() : undefined);
  const t = (value - p.min) / (p.max - p.min || 1);
  const A0 = Math.PI * 0.75, A1 = Math.PI * 2.25;
  const a = A0 + t * (A1 - A0);
  const pad = accent ? 12 : props.encoder ? 2 : 7; // room for ticks / ring
  const W = size + pad * 2;
  const c = W / 2, rBody = size / 2, rCap = rBody * 0.62;
  const ticks = props.encoder ? [] : Array.from({ length: 11 }, (_, i) => A0 + (i / 10) * (A1 - A0));
  const origin = p.center !== undefined ? A0 + ((p.center - p.min) / (p.max - p.min)) * (A1 - A0) : A0;
  const [x0, y0] = polar(c, c, rCap * 0.2, a);
  const [x1, y1] = polar(c, c, rCap * 0.95, a);
  const [x2, y2] = polar(c, c, rBody * 0.98, a);
  const isShape = p.id.endsWith('.shape') && p.id.startsWith('osc');
  return (
    <div className={`ctl knob ${locked ? 'locked' : ''} ${flash ? 'flash' : ''}`} title={`${p.name}: ${formatValue(p, value)}${p.unsure ? ' (mapping unconfirmed)' : ''}\nDrag/wheel to set${clickMode === 'random' ? ' · click to randomize' : ''} · Shift = fine`}>
      <LockBadge locked={locked} onToggle={onToggleLock} />
      <svg width={W} height={W} {...drag} style={{ touchAction: 'none', cursor: 'ns-resize', overflow: 'visible' }}>
        {ticks.map((ta, i) => {
          const [ax, ay] = polar(c, c, rBody + 2, ta);
          const [bx, by] = polar(c, c, rBody + (i % 5 === 0 ? 6 : 4.5), ta);
          return <line key={i} x1={ax} y1={ay} x2={bx} y2={by} className="tick" />;
        })}
        {accent && <circle cx={c} cy={c} r={rBody + 5} className="ring" style={{ stroke: accent }} />}
        {accent && Array.from({ length: 21 }, (_, i) => {
          const ta = A0 + (i / 20) * (A1 - A0);
          const [ax, ay] = polar(c, c, rBody + 6, ta);
          const [bx, by] = polar(c, c, rBody + (i % 5 === 0 ? 12 : 9), ta);
          return <line key={'o' + i} x1={ax} y1={ay} x2={bx} y2={by} style={{ stroke: accent, strokeWidth: 1.4 }} />;
        })}
        {isShape && SHAPE_GLYPHS.map((g, i) => {
          const pos = [[-6, W - 4], [-6, -6], [W - 6, -6], [W - 6, W - 4]][i];
          return <path key={i} d={g} transform={`translate(${pos[0]},${pos[1]}) scale(.85)`} className="glyph" />;
        })}
        <circle cx={c} cy={c} r={rBody} className="body" />
        {Math.abs(a - origin) > 0.01 && (
          <path d={arc(c, c, rBody - 2.2, Math.min(origin, a), Math.max(origin, a))} className="fill" style={accent ? { stroke: accent } : undefined} />
        )}
        <circle cx={c} cy={c} r={rCap} className="cap" />
        <line x1={x0} y1={y0} x2={x1} y2={y1} className="pointer-cap" />
        <line x1={x1} y1={y1} x2={x2} y2={y2} className="pointer" />
      </svg>
      <div className={`silk ${changed ? 'changed' : ''}`}>{props.label ?? p.label}{p.unsure ? '*' : ''}</div>
      <div className="val">{formatValue(p, value)}</div>
    </div>
  );
}

export function Toggle(props: ControlProps) {
  const { p, value, locked, flash, clickMode, onSet, onRandom, onToggleLock, changed } = props;
  return (
    <div className={`ctl toggle ${locked ? 'locked' : ''} ${flash ? 'flash' : ''}`} title={`${p.name}: ${value ? 'On' : 'Off'}`}>
      <LockBadge locked={locked} onToggle={onToggleLock} />
      <button className={`hw-btn ${value ? 'lit' : ''}`}
        onClick={() => clickMode === 'random' ? onRandom() : onSet(value ? 0 : 1)} />
      <div className={`silk ${changed ? 'changed' : ''}`}>{props.label ?? p.label}{p.unsure ? '*' : ''}</div>
    </div>
  );
}

/** A panel button that steps through an enumeration (e.g. LFO SHAPE, DEST, ENV ROUTING). */
export function CycleButton(props: ControlProps) {
  const { p, value, locked, flash, clickMode, onSet, onRandom, onToggleLock, changed } = props;
  const n = p.max - p.min + 1;
  return (
    <div className={`ctl toggle ${locked ? 'locked' : ''} ${flash ? 'flash' : ''}`} title={`${p.name}: ${formatValue(p, value)}\nWheel to change`}>
      <LockBadge locked={locked} onToggle={onToggleLock} />
      <button className="hw-btn"
        onClick={e => clickMode === 'random' ? onRandom() : onSet(p.min + ((value - p.min + (e.shiftKey ? n - 1 : 1)) % n))}
        onWheel={e => onSet(p.min + ((value - p.min + (e.deltaY < 0 ? 1 : n - 1)) % n))} />
      <div className={`silk ${changed ? 'changed' : ''}`}>{props.label ?? p.label}</div>
      <div className="val">{formatValue(p, value)}</div>
    </div>
  );
}

export function EnumDisplay(props: ControlProps & { wide?: boolean }) {
  const { p, value, locked, flash, clickMode, onSet, onRandom, onToggleLock, changed } = props;
  const n = p.max - p.min + 1;
  const step = (d: number) => onSet(p.min + ((value - p.min + d + n) % n));
  return (
    <div className={`ctl enum ${locked ? 'locked' : ''} ${flash ? 'flash' : ''} ${props.wide ? 'wide' : ''}`} title={`${p.name}: ${formatValue(p, value)}\nWheel to change`}>
      <LockBadge locked={locked} onToggle={onToggleLock} />
      <button className={`lcd ${changed ? 'changed' : ''}`}
        onClick={e => clickMode === 'random' ? onRandom() : step(e.shiftKey ? -1 : 1)}
        onWheel={e => step(e.deltaY < 0 ? 1 : -1)}>
        {formatValue(p, value)}
      </button>
      <div className="silk">{props.label ?? p.label}</div>
    </div>
  );
}

export function Steps(props: ControlProps) {
  const { p, value, locked, flash, clickMode, onSet, onRandom, onToggleLock } = props;
  return (
    <div className={`ctl steps ${locked ? 'locked' : ''} ${flash ? 'flash' : ''}`} title={`${p.name}: ${formatValue(p, value)}`}>
      <LockBadge locked={locked} onToggle={onToggleLock} />
      <div className="step-row">
        {p.labels!.map((l, i) => (
          <button key={i} className={`step ${i === value ? 'lit' : ''}`}
            onClick={() => clickMode === 'random' ? onRandom() : onSet(i)}>
            <span className="led" /><span className="step-l">{l}</span>
          </button>
        ))}
      </div>
      <div className="silk">{props.label ?? p.label}</div>
    </div>
  );
}

export function Control(props: ControlProps & { wide?: boolean }) {
  if (props.as === 'knob') return <Knob {...props} />;
  if (props.as === 'button') return props.p.kind === 'toggle' ? <Toggle {...props} /> : <CycleButton {...props} />;
  switch (props.p.kind) {
    case 'knob': return <Knob {...props} />;
    case 'toggle': return <Toggle {...props} />;
    case 'steps': return <Steps {...props} />;
    default: return <EnumDisplay {...props} />;
  }
}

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

export function Knob(props: ControlProps) {
  const { p, value, locked, changed, flash, size = 44, accent, clickMode, onSet, onRandom, onToggleLock } = props;
  const drag = useDrag(p, value, onSet, () => clickMode === 'random' ? onRandom() : undefined);
  const t = (value - p.min) / (p.max - p.min || 1);
  const A0 = Math.PI * 0.75, A1 = Math.PI * 2.25;
  const a = A0 + t * (A1 - A0);
  const origin = p.center !== undefined ? A0 + ((p.center - p.min) / (p.max - p.min)) * (A1 - A0) : A0;
  const r = size / 2;
  const [px, py] = polar(r, r, r * 0.55, a);
  return (
    <div className={`ctl knob ${locked ? 'locked' : ''} ${flash ? 'flash' : ''}`} title={`${p.name}: ${formatValue(p, value)}${p.unsure ? ' (mapping unconfirmed)' : ''}\nDrag/wheel to set · ${clickMode === 'random' ? 'click to randomize' : ''} · Shift = fine`}>
      <LockBadge locked={locked} onToggle={onToggleLock} />
      <svg width={size} height={size} {...drag} style={{ touchAction: 'none', cursor: 'ns-resize' }}>
        <path d={arc(r, r, r - 3, A0, A1)} className="track" />
        {Math.abs(a - origin) > 0.01 && (
          <path d={arc(r, r, r - 3, Math.min(origin, a), Math.max(origin, a))} className="fill" style={accent ? { stroke: accent } : undefined} />
        )}
        <circle cx={r} cy={r} r={r * 0.68} className="cap" />
        <line x1={r} y1={r} x2={px} y2={py} className="pointer" />
      </svg>
      <div className={`val ${changed ? 'changed' : ''}`}>{formatValue(p, value)}</div>
      <div className="silk">{props.label ?? p.label}{p.unsure ? '*' : ''}</div>
    </div>
  );
}

export function Toggle(props: ControlProps) {
  const { p, value, locked, flash, clickMode, onSet, onRandom, onToggleLock, changed } = props;
  return (
    <div className={`ctl toggle ${locked ? 'locked' : ''} ${flash ? 'flash' : ''}`} title={`${p.name}: ${value ? 'On' : 'Off'}`}>
      <LockBadge locked={locked} onToggle={onToggleLock} />
      <button className={`led-btn ${value ? 'lit' : ''} ${changed ? 'changed' : ''}`}
        onClick={() => clickMode === 'random' ? onRandom() : onSet(value ? 0 : 1)}>
        <span className="led" />
      </button>
      <div className="silk">{props.label ?? p.label}{p.unsure ? '*' : ''}</div>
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
  switch (props.p.kind) {
    case 'knob': return <Knob {...props} />;
    case 'toggle': return <Toggle {...props} />;
    case 'steps': return <Steps {...props} />;
    default: return <EnumDisplay {...props} />;
  }
}

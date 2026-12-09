import type { ReactNode } from 'react';
import { Control, type ClickMode } from './Controls';
import { PARAMS, PARAM_BY_ID, SECTION_TITLES, type SectionId, getValue } from './take5/params';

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
}

const ORANGE = '#f0782d';

interface SectionProps {
  id: SectionId; ids?: string[]; tone: 'dark' | 'voice'; children: ReactNode; className?: string; title?: string;
  locked: Set<string>;
  onToggleSectionLock: (section: SectionId, ids?: string[]) => void;
  onRandomSection: (section: SectionId, ids?: string[]) => void;
}

function Section({ id, ids, tone, children, className = '', title, locked, onToggleSectionLock, onRandomSection }: SectionProps) {
  const sectionIds = ids ?? PARAMS.filter(p => p.section === id).map(p => p.id);
  const allLocked = sectionIds.every(x => locked.has(x));
  const t = title ?? SECTION_TITLES[id];
  const head = (
    <div className="sec-head">
      <button className="sec-title" title="Click: randomize this section (respects locks and amount)"
        onClick={() => onRandomSection(id, ids)}>{t}</button>
      <button className={`lock sec-lock ${allLocked ? 'on' : ''}`} title="Lock / unlock whole section"
        onClick={() => onToggleSectionLock(id, ids)}>{allLocked ? '🔒' : '🔓'}</button>
    </div>
  );
  return (
    <section className={`sec ${tone} ${className}`}>
      {tone === 'dark' && head}
      <div className="sec-body">{children}</div>
      {tone === 'voice' && head}
    </section>
  );
}


export function Panel(props: PanelProps) {
  const { data, original, locked, flashing, clickMode } = props;

  const c = (id: string, o: { size?: number; label?: string; accent?: string; wide?: boolean } = {}) => {
    const p = PARAM_BY_ID[id];
    const v = getValue(data, p);
    return (
      <Control key={id} p={p} value={v} locked={locked.has(id)} flash={flashing.has(id)}
        changed={!!original && getValue(original, p) !== v} clickMode={clickMode}
        size={o.size} label={o.label} accent={o.accent} wide={o.wide}
        onSet={x => props.onSet(id, x)} onRandom={() => props.onRandomParam(id)} onToggleLock={() => props.onToggleLock(id)} />
    );
  };

  const sp = { locked, onToggleSectionLock: props.onToggleSectionLock, onRandomSection: props.onRandomSection };
  const modIds = (i: number) => [`mod${i}.source`, `mod${i}.amount`, `mod${i}.destination`];
  const allMod = Array.from({ length: 16 }, (_, i) => modIds(i + 1)).flat();

  return (
    <div className="plate">
      <div className="plate-brand">
        <span className="brand-seq">SEQUENTIAL</span>
        <span className="brand-model">TAKE 5</span>
        <span className="brand-sub">compact 5-voice poly synth</span>
      </div>

      {/* Upper (dark) strip */}
      <div className="strip upper">
        <Section {...sp} id="program" tone="dark" title="Master">
          <div className="row">{c('program.volume', { size: 48, label: 'Volume' })}{c('bend.up', { size: 30 })}{c('bend.down', { size: 30 })}</div>
        </Section>
        <Section {...sp} id="arp" tone="dark" title="Clock / Arp">
          <div className="row">{c('clock.bpm', { size: 34 })}{c('clock.divide')}</div>
          <div className="row">{c('arp.on')}{c('arp.mode')}{c('arp.range')}{c('arp.repeats')}</div>
        </Section>
        <Section {...sp} id="lfo" tone="dark" ids={PARAMS.filter(p => p.section === 'lfo').map(p => p.id)}>
          {[1, 2].map(n => (
            <div className="row numbered" key={n}>
              <span className="row-num">{n}</span>
              {c(`lfo${n}.shape`)}{c(`lfo${n}.frequency`, { size: 36 })}{c(`lfo${n}.amount`, { size: 36 })}
              {c(`lfo${n}.destination`, { wide: true })}{c(`lfo${n}.sync`)}{c(`lfo${n}.syncRate`)}{c(`lfo${n}.noteReset`)}{c(`lfo${n}.slew`, { size: 28 })}
            </div>
          ))}
        </Section>
        <Section {...sp} id="fx" tone="dark">
          <div className="row">{c('fx.on')}{c('fx.type', { wide: true })}{c('fx.sync')}{c('fx.syncRate')}</div>
          <div className="row">{c('fx.time', { size: 38 })}{c('fx.mix', { size: 38 })}{c('fx.misc', { size: 38 })}</div>
        </Section>
        <Section {...sp} id="reverb" tone="dark">
          <div className="row">{c('reverb.on')}{c('reverb.mix', { size: 36 })}{c('reverb.size', { size: 36 })}</div>
          <div className="row">{c('reverb.predelay', { size: 36 })}{c('reverb.decay', { size: 36 })}{c('reverb.tone', { size: 36 })}</div>
        </Section>
        <Section {...sp} id="character" tone="dark">
          <div className="row">{c('character.overdrive', { size: 40 })}{c('character.vintage', { size: 40 })}</div>
          <div className="row">{c('glide.on')}{c('osc1.glideRate', { size: 30 })}{c('osc2.glideRate', { size: 30 })}{c('glide.mode')}</div>
        </Section>
        <Section {...sp} id="unison" tone="dark">
          <div className="row">{c('unison.on')}{c('unison.voices', { size: 30 })}</div>
          <div className="row">{c('unison.detune', { size: 30 })}{c('unison.keyMode')}</div>
        </Section>
      </div>

      {/* Lower (blue-grey voice) strip */}
      <div className="strip lower">
        <Section {...sp} id="osc" tone="voice">
          {[1, 2].map(n => (
            <div className="row numbered" key={n}>
              <span className="row-num">{n}</span>
              {c(`osc${n}.octave`)}{c(`osc${n}.fine`, { size: 44 })}{c(`osc${n}.shape`, { size: 44 })}{c(`osc${n}.keyFollow`)}
            </div>
          ))}
          <div className="row">{c('osc.sync')}{c('osc2.filterBypass')}</div>
        </Section>
        <Section {...sp} id="mixer" tone="voice">
          <div className="row">{c('mixer.osc1', { size: 40 })}{c('mixer.sub', { size: 40 })}</div>
          <div className="row">{c('mixer.osc2', { size: 40 })}{c('mixer.noise', { size: 40 })}</div>
          <div className="row">{c('osc.fm')}</div>
        </Section>
        <Section {...sp} id="filter" tone="voice">
          <div className="row">{c('filter.cutoff', { size: 84, accent: ORANGE })}</div>
          <div className="row">{c('filter.resonance', { size: 40 })}{c('filter.drive', { size: 40 })}{c('filter.keyAmount', { size: 40 })}</div>
        </Section>
        <Section {...sp} id="env" tone="voice">
          {[1, 2].map(n => (
            <div className="row numbered" key={n}>
              <span className="row-num">{n}</span>
              {c(`env${n}.attack`, { size: 40 })}{c(`env${n}.decay`, { size: 40 })}{c(`env${n}.sustain`, { size: 40 })}
              {c(`env${n}.release`, { size: 40 })}{c(`env${n}.amount`, { size: 40 })}{c(`env${n}.velocity`)}
            </div>
          ))}
          <div className="row">{c('env.routing', { wide: true })}{c('env1.auxDest', { wide: true })}{c('env.repeat')}</div>
        </Section>
      </div>

      {/* Modulation matrix (menu page on the synth) */}
      <div className="strip matrix">
        <Section {...sp} id="mod" tone="dark" ids={allMod} title="Modulation matrix (16 slots)">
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
        </Section>
      </div>
    </div>
  );
}

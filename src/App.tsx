import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as midi from './midi';
import { Panel, MenuParams } from './Panel';
import type { ClickMode } from './Controls';
import {
  editBufferDump, FACTORY_BANK_OFFSET, getName, identityRequest, parseDump, programDump, PROGRAMS_PER_BANK,
  requestEditBuffer, requestProgram, setName, slotLabel, splitSysex, USER_BANKS,
} from './take5/sysex';
import { PARAMS, PARAM_BY_ID, type SectionId, getValue, initPatch, setValue } from './take5/params';
import { randomizeParam, randomizePatch } from './take5/randomize';
import { TEMPLATES, type Category } from './take5/templates';

// ---------- types ----------
interface Slot {
  data: Uint8Array; // working copy (what will be written)
  original: Uint8Array | null; // as last read from the synth / file
}
type Slots = Record<string, Slot>;
const key = (bank: number, prog: number) => `${bank}:${prog}`;
const parseKey = (k: string) => k.split(':').map(Number) as [number, number];
const isFactory = (k: string) => parseKey(k)[0] >= FACTORY_BANK_OFFSET;
const same = (a: Uint8Array | null, b: Uint8Array | null) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
const isDirty = (s?: Slot) => !!s && !same(s.data, s.original);

interface Synth { id: string; name: string; match: RegExp }
const SYNTHS: Synth[] = [{ id: 'take5', name: 'Sequential Take 5', match: /take\s*5/i }];

const LS = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

function download(name: string, bytes: Uint8Array) {
  const blob = new Blob([bytes as BlobPart], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function concat(chunks: Uint8Array[]) {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

const defaultLocks = () => PARAMS.filter(p => p.lockedByDefault).map(p => p.id);

export default function App() {
  // ---------- MIDI ----------
  const [ports, setPorts] = useState<midi.Ports>({ inputs: [], outputs: [] });
  const [midiError, setMidiError] = useState<string | null>(null);
  const [synthId, setSynthId] = useState('take5');
  const [inId, setInId] = useState<string | null>(null);
  const [outId, setOutId] = useState<string | null>(null);
  const [channel, setChannel] = useState(LS.get('t5.channel', 0));
  const [status, setStatus] = useState('Not connected');
  const synth = SYNTHS.find(s => s.id === synthId)!;

  const connect = useCallback(async () => {
    try {
      const p = await midi.initMidi(setPorts);
      setPorts(p);
      setMidiError(null);
      const i = p.inputs.find(x => synth.match.test(x.name ?? '')) ?? null;
      const o = p.outputs.find(x => synth.match.test(x.name ?? '')) ?? null;
      if (i) setInId(i.id);
      if (o) setOutId(o.id);
      setStatus(i && o ? `Found ${synth.name}` : 'MIDI ready. Pick the Take 5 ports.');
    } catch (e) {
      setMidiError((e as Error).message || 'MIDI access was refused (SysEx permission is required).');
    }
  }, [synth]);

  useEffect(() => { connect(); }, [connect]);
  useEffect(() => { midi.bindPorts(inId, outId); }, [inId, outId, ports]);
  useEffect(() => LS.set('t5.channel', channel), [channel]);

  // ---------- library ----------
  const [slots, setSlots] = useState<Slots>({});
  const [view, setView] = useState<'user' | 'factory'>('user');
  const [libTab, setLibTab] = useState<'synth' | 'sounds'>('synth');
  const [cat, setCat] = useState<Category | 'All'>('All');
  const [bank, setBank] = useState(0);
  const [selected, setSelected] = useState<string>(key(0, 0));
  const [scratch, setScratch] = useState<Slot>({ data: initPatch(), original: null }); // used when the slot is empty
  const [busy, setBusy] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<string | null>(null);

  const wireBank = view === 'user' ? bank : bank + FACTORY_BANK_OFFSET;
  const current: Slot = slots[selected] ?? scratch;
  const dirtyKeys = useMemo(() => Object.keys(slots).filter(k => !isFactory(k) && isDirty(slots[k])), [slots]);

  const updateCurrent = (fn: (d: Uint8Array) => void) => {
    const d = current.data.slice();
    fn(d);
    if (slots[selected]) setSlots(prev => ({ ...prev, [selected]: { ...prev[selected], data: d } }));
    else setScratch(s => ({ ...s, data: d }));
  };

  // ---------- history (undo/redo for the selected patch) ----------
  const hist = useRef<{ undo: Uint8Array[]; redo: Uint8Array[]; key: string }>({ undo: [], redo: [], key: '' });
  if (hist.current.key !== selected) hist.current = { undo: [], redo: [], key: selected };
  const pushHistory = () => { hist.current.undo.push(current.data.slice()); hist.current.redo = []; if (hist.current.undo.length > 100) hist.current.undo.shift(); };
  const undo = () => { const h = hist.current; const prev = h.undo.pop(); if (!prev) return; h.redo.push(current.data.slice()); updateCurrent(d => d.set(prev)); };
  const redo = () => { const h = hist.current; const nxt = h.redo.pop(); if (!nxt) return; h.undo.push(current.data.slice()); updateCurrent(d => d.set(nxt)); };

  // ---------- audition (send edit buffer to the synth) ----------
  const [audition, setAudition] = useState<'sysex' | 'nrpn' | 'off'>(LS.get('t5.audition', 'sysex'));
  useEffect(() => LS.set('t5.audition', audition), [audition]);
  const auditionTimer = useRef<number>();
  const lastSent = useRef<Uint8Array | null>(null);
  useEffect(() => {
    if (audition === 'off' || !midi.hasOutput()) return;
    clearTimeout(auditionTimer.current);
    auditionTimer.current = window.setTimeout(() => {
      const data = current.data;
      try {
        if (audition === 'sysex') midi.send(editBufferDump(data));
        else if (lastSent.current) {
          for (const p of PARAMS) {
            if (p.nrpn === undefined) continue;
            const v = getValue(data, p);
            if (getValue(lastSent.current, p) !== v) midi.sendNrpn(channel, p.nrpn, v);
          }
        } else midi.send(editBufferDump(data));
        lastSent.current = data.slice();
      } catch (e) { setStatus((e as Error).message); }
    }, 60);
  }, [current.data, audition, channel]);

  // ---------- locks + randomizer ----------
  const [locked, setLocked] = useState<Set<string>>(() => new Set(LS.get<string[]>('t5.locks', defaultLocks())));
  useEffect(() => LS.set('t5.locks', [...locked]), [locked]);
  const [amount, setAmount] = useState<number>(LS.get('t5.amount', 15));
  const [varCount, setVarCount] = useState(LS.get('t5.varCount', 7));
  useEffect(() => LS.set('t5.varCount', varCount), [varCount]);
  useEffect(() => LS.set('t5.amount', amount), [amount]);
  const [clickMode, setClickMode] = useState<ClickMode>(LS.get('t5.click', 'random'));
  useEffect(() => LS.set('t5.click', clickMode), [clickMode]);
  const [flashing, setFlashing] = useState<Set<string>>(new Set());
  const flash = (ids: string[]) => { setFlashing(new Set(ids)); setTimeout(() => setFlashing(new Set()), 450); };

  const toggleLock = (id: string) => setLocked(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const sectionIds = (sec: SectionId, ids?: string[]) => ids ?? PARAMS.filter(p => p.section === sec).map(p => p.id);
  const toggleSectionLock = (sec: SectionId, ids?: string[]) => setLocked(s => {
    const list = sectionIds(sec, ids); const n = new Set(s);
    const all = list.every(x => n.has(x));
    list.forEach(x => all ? n.delete(x) : n.add(x));
    return n;
  });

  const doRandomize = (only?: string[]) => {
    pushHistory();
    let changed: string[] = [];
    updateCurrent(d => {
      changed = randomizePatch(d, amount / 100, locked, Math.random, only?.map(id => PARAM_BY_ID[id]));
    });
    flash(changed);
    setStatus(`Randomized ${amount}%: ${changed.length} parameters changed`);
  };
  const randomOne = (id: string) => {
    pushHistory();
    const p = PARAM_BY_ID[id];
    // A click always changes discrete controls; knobs move by the amount.
    updateCurrent(d => { randomizeParam(d, p, p.kind === 'knob' ? amount / 100 : 1); });
    flash([id]);
  };
  const setParam = (id: string, v: number) => {
    const p = PARAM_BY_ID[id];
    if (getValue(current.data, p) === Math.max(p.min, Math.min(p.max, Math.round(v)))) return;
    if (!dragEditing.current) { pushHistory(); dragEditing.current = true; setTimeout(() => (dragEditing.current = false), 400); }
    updateCurrent(d => setValue(d, p, v));
  };
  const dragEditing = useRef(false);

  // keyboard shortcuts
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (e.key === 'r' && !e.metaKey && !e.ctrlKey) doRandomize();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  // ---------- reading from the synth ----------
  const readOne = async (b: number, p: number) => {
    const data = await midi.request(requestProgram(b, p), msg => {
      const r = parseDump(msg);
      return r && r.kind === 'program' && r.bank === b && r.program === p ? r.data : null;
    }, 4000);
    setSlots(prev => ({ ...prev, [key(b, p)]: { data: data.slice(), original: data } }));
  };

  const readBanks = async (banks: number[]) => {
    if (!midi.hasOutput() || !midi.hasInput()) { setStatus('Select MIDI input and output first.'); return; }
    cancelRef.current = false;
    let n = 0, fails = 0;
    const total = banks.length * PROGRAMS_PER_BANK;
    for (const b of banks) {
      for (let p = 0; p < PROGRAMS_PER_BANK; p++) {
        if (cancelRef.current) { setBusy(null); setStatus(`Stopped after ${n} programs.`); return; }
        setBusy(`Reading ${slotLabel(b, p)} (${++n}/${total})`);
        try { await readOne(b, p); } catch { fails++; if (fails >= 3 && n <= 3) { setBusy(null); setStatus('No reply. In Globals set MIDI Sysex On, Sysex Cable = USB (or MIDI), MIDI Out Select = USB/All.'); return; } }
      }
    }
    setBusy(null);
    setStatus(`Read ${n - fails} programs${fails ? `, ${fails} failed` : ''}.`);
  };

  const readEditBuffer = async () => {
    try {
      const data = await midi.request(requestEditBuffer(), m => { const r = parseDump(m); return r?.kind === 'edit' ? r.data : null; });
      pushHistory();
      updateCurrent(d => d.set(data));
      setStatus('Loaded the synth’s current sound (edit buffer) into the editor.');
    } catch (e) { setStatus((e as Error).message); }
  };

  const identify = async () => {
    try {
      const r = await midi.request(identityRequest(), m => (m[0] === 0xf0 && m[1] === 0x7e && m[3] === 0x06 && m[4] === 0x02 ? m : null), 2000);
      setStatus(`Identity reply: ${[...r].map(x => x.toString(16).padStart(2, '0')).join(' ')}`);
    } catch (e) { setStatus((e as Error).message); }
  };

  // ---------- writing ----------
  const [backupOnWrite, setBackupOnWrite] = useState(LS.get('t5.backup', true));
  useEffect(() => LS.set('t5.backup', backupOnWrite), [backupOnWrite]);

  const writeSlots = async (keys: string[]) => {
    if (!midi.hasOutput()) { setStatus('Select a MIDI output first.'); return; }
    const list = keys.filter(k => !isFactory(k) && slots[k]);
    if (!list.length) return;
    const names = list.map(k => `${slotLabel(...parseKey(k))}  ${getName(slots[k].data)}`).join('\n');
    if (!confirm(`Overwrite ${list.length} program(s) on the Take 5?\n\n${names}`)) return;
    if (backupOnWrite) {
      const originals = list.filter(k => slots[k].original).map(k => programDump(...parseKey(k), slots[k].original!));
      if (originals.length) download(`take5-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.syx`, concat(originals));
    }
    cancelRef.current = false;
    let i = 0;
    for (const k of list) {
      if (cancelRef.current) break;
      setBusy(`Writing ${slotLabel(...parseKey(k))} (${++i}/${list.length})`);
      midi.send(programDump(...parseKey(k), slots[k].data));
      await midi.sleep(300);
    }
    setSlots(prev => {
      const n = { ...prev };
      list.slice(0, i).forEach(k => (n[k] = { ...n[k], original: n[k].data.slice() }));
      return n;
    });
    setBusy(null);
    setStatus(`Wrote ${i} program(s). Re-read the bank to verify if you like.`);
  };

  // ---------- drag & drop ----------
  const onDrop = (target: string, e: React.DragEvent) => {
    e.preventDefault();
    setDropHint(null);
    const src = dragKey ?? e.dataTransfer.getData('text/plain');
    setDragKey(null);
    if (!src || src === target) return;
    if (isFactory(target)) { setStatus('Factory slots are read-only. Drop onto a user slot.'); return; }
    const s = src.startsWith('tpl:') ? { data: TEMPLATES[+src.slice(4)].build(), original: null }
      : slots[src] ?? (src === selected ? scratch : undefined);
    if (!s) return;
    const swap = e.altKey && !src.startsWith('tpl:');
    setSlots(prev => {
      const n = { ...prev };
      const t = prev[target];
      n[target] = { data: s.data.slice(), original: t?.original ?? null };
      if (swap && t && !isFactory(src)) n[src] = { data: t.data.slice(), original: prev[src]?.original ?? null };
      return n;
    });
    setSelected(target);
    setStatus(src.startsWith('tpl:')
      ? `Placed “${TEMPLATES[+src.slice(4)].name}” in ${slotLabel(...parseKey(target))}. Randomize at 5–20 % for a close variation. (not written yet)`
      : `${swap ? 'Swapped' : 'Copied'} ${slotLabel(...parseKey(src))} ${swap ? '<->' : '->'} ${slotLabel(...parseKey(target))} (not written yet)`);
  };

  // ---------- variations: fill the following slots of this bank with similar sounds ----------
  const makeVariations = (count: number) => {
    if (view !== 'user') { setStatus('Switch to a user bank first.'); return; }
    const start = sb === wireBank ? sp + 1 : 0;
    const targets = Array.from({ length: count }, (_, i) => start + i).filter(p => p < 16);
    if (!targets.length) { setStatus('No slots left after the selected one in this bank.'); return; }
    const occupied = targets.filter(p => slots[key(wireBank, p)]);
    if (occupied.length && !confirm(`Replace ${occupied.length} loaded slot(s) in bank ${bank + 1} with variations? (Nothing is written to the synth until you press Write.)`)) return;
    const baseName = getName(current.data).replace(/\s+v\d+$/, '').slice(0, 16);
    setSlots(prev => {
      const n = { ...prev };
      targets.forEach((p, i) => {
        const d = current.data.slice();
        randomizePatch(d, amount / 100, locked);
        setName(d, `${baseName} v${i + 1}`);
        n[key(wireBank, p)] = { data: d, original: prev[key(wireBank, p)]?.original ?? null };
      });
      return n;
    });
    setStatus(`Made ${targets.length} variation(s) at ${amount}% in ${slotLabel(wireBank, targets[0])}–${slotLabel(wireBank, targets[targets.length - 1])}. Audition them, then Write.`);
  };

  // ---------- files ----------
  const fileRef = useRef<HTMLInputElement>(null);
  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    let progs = 0, edits = 0;
    const add: Slots = {};
    for (const f of [...files]) {
      const msgs = splitSysex(new Uint8Array(await f.arrayBuffer()));
      for (const m of msgs) {
        const r = parseDump(m);
        if (!r) continue;
        if (r.kind === 'program' && r.bank < 32 && r.program < 16) {
          add[key(r.bank, r.program)] = { data: r.data.slice(), original: slots[key(r.bank, r.program)]?.original ?? null };
          progs++;
        } else if (r.kind === 'edit') {
          pushHistory(); updateCurrent(d => d.set(r.data)); edits++;
        }
      }
    }
    setSlots(prev => ({ ...prev, ...add }));
    setStatus(`Imported ${progs} program(s)${edits ? ` and ${edits} edit-buffer sound(s)` : ''}. Imported programs show as changed until written.`);
  };
  const exportKeys = (keys: string[], name: string) => {
    const frames = keys.filter(k => slots[k]).map(k => programDump(...parseKey(k), slots[k].data));
    if (frames.length) download(name, concat(frames)); else setStatus('Nothing loaded to export.');
  };

  // ---------- render ----------
  const bankKeys = Array.from({ length: PROGRAMS_PER_BANK }, (_, p) => key(wireBank, p));
  const selName = getName(current.data);
  const [sb, sp] = parseKey(selected);

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">TAKE 5 <b>LAB</b></div>
        <label>Synth
          <select value={synthId} onChange={e => setSynthId(e.target.value)}>
            {SYNTHS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>MIDI in
          <select value={inId ?? ''} onChange={e => setInId(e.target.value || null)}>
            <option value="">—</option>
            {ports.inputs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>MIDI out
          <select value={outId ?? ''} onChange={e => setOutId(e.target.value || null)}>
            <option value="">—</option>
            {ports.outputs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Ch
          <select value={channel} onChange={e => setChannel(+e.target.value)}>
            {Array.from({ length: 16 }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
          </select>
        </label>
        <button onClick={connect}>Rescan</button>
        <button onClick={identify} disabled={!outId}>Identify</button>
        <div className="status">{midiError ? <span className="err">{midiError}</span> : busy ?? status}
          {busy && <button className="small" onClick={() => (cancelRef.current = true)}>Stop</button>}
        </div>
      </header>

      <div className="main">
        {/* ---------- Library ---------- */}
        <aside className="library">
          <div className="lib-tabs">
            <button className={libTab === 'synth' && view === 'user' ? 'on' : ''} onClick={() => { setLibTab('synth'); setView('user'); }}>User</button>
            <button className={libTab === 'synth' && view === 'factory' ? 'on' : ''} onClick={() => { setLibTab('synth'); setView('factory'); }}>Factory</button>
            <button className={libTab === 'sounds' ? 'on' : ''} onClick={() => { setLibTab('sounds'); setView('user'); }}>50 Sounds</button>
          </div>
          {libTab === 'sounds' && (
            <div className="sounds">
              <div className="cats">
                {(['All', 'Dub Chord', 'Lead', 'Pad', 'Bass', 'Keys', 'FX'] as const).map(c => (
                  <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>
                ))}
              </div>
              <ul className="slots tpl-list">
                {TEMPLATES.map((t, i) => ({ t, i })).filter(({ t }) => cat === 'All' || t.category === cat).map(({ t, i }) => (
                  <li key={i} className={`slot tpl ${selected === 'scratch' && getName(scratch.data) === t.name ? 'sel' : ''}`} draggable
                    onDragStart={e => { setDragKey(`tpl:${i}`); e.dataTransfer.setData('text/plain', `tpl:${i}`); e.dataTransfer.effectAllowed = 'copy'; }}
                    onDragEnd={() => { setDragKey(null); setDropHint(null); }}
                    onClick={() => { setScratch({ data: t.build(), original: null }); setSelected('scratch'); setStatus(`Loaded “${t.name}” into the editor. Drag it onto a user slot to keep it.`); }}
                    title="Click to hear it in the editor. Drag onto a user slot to place it.">
                    <span className={`cat-tag c-${t.category.replace(' ', '')}`}>{t.category}</span>
                    <span className="name">{t.name}</span>
                  </li>
                ))}
              </ul>
              <p className="hint">Click a sound to hear it, or drag it onto a user slot below. Then randomize at <b>5–20 %</b> for similar sounds, or use <b>Fill with variations</b>. “1F” sounds use chord memory (one finger plays the chord).</p>
            </div>
          )}
          <>
          <div className="banks">
            {Array.from({ length: USER_BANKS }, (_, b) => {
              const wb = view === 'user' ? b : b + FACTORY_BANK_OFFSET;
              const dirty = Array.from({ length: 16 }, (_, p) => isDirty(slots[key(wb, p)])).some(Boolean) && view === 'user';
              return (
                <button key={b} className={`bank ${bank === b ? 'on' : ''} ${dirty ? 'dirty' : ''}`}
                  onClick={() => setBank(b)}
                  onDragOver={e => { e.preventDefault(); if (bank !== b) setBank(b); }}>
                  {b + 1}
                </button>
              );
            })}
          </div>
          <ul className="slots">
            {bankKeys.map(k => {
              const s = slots[k];
              const [b, p] = parseKey(k);
              const dirty = isDirty(s) && !isFactory(k);
              return (
                <li key={k}
                  className={`slot ${k === selected ? 'sel' : ''} ${dirty ? 'dirty' : ''} ${s ? '' : 'empty'} ${dropHint === k ? 'drop' : ''}`}
                  draggable={!!s}
                  onDragStart={e => { setDragKey(k); e.dataTransfer.setData('text/plain', k); e.dataTransfer.effectAllowed = 'copyMove'; }}
                  onDragEnd={() => { setDragKey(null); setDropHint(null); }}
                  onDragOver={e => { if (!isFactory(k)) { e.preventDefault(); e.dataTransfer.dropEffect = e.altKey ? 'move' : 'copy'; setDropHint(k); } }}
                  onDragLeave={() => setDropHint(h => (h === k ? null : h))}
                  onDrop={e => onDrop(k, e)}
                  onClick={() => setSelected(k)}
                  onDoubleClick={() => { if (!s && midi.hasOutput()) readOne(b, p).catch(err => setStatus(err.message)); }}
                  title={s ? 'Drag onto another slot to copy (hold Alt/Option to swap)' : 'Not read yet. Double-click to read it from the synth.'}>
                  <span className="num">{slotLabel(b, p)}</span>
                  <span className="name">{s ? getName(s.data) || '(no name)' : '—'}</span>
                  {dirty && <span className="dot" title="Changed, not written to the synth">●</span>}
                </li>
              );
            })}
          </ul>
          <div className="lib-actions">
            <button onClick={() => readBanks([wireBank])} disabled={!!busy}>Read bank</button>
            <button onClick={() => readBanks(Array.from({ length: 16 }, (_, b) => (view === 'user' ? b : b + FACTORY_BANK_OFFSET)))} disabled={!!busy}>Read all {view}</button>
            <button onClick={() => fileRef.current?.click()}>Import .syx</button>
            <input ref={fileRef} type="file" accept=".syx,.SYX" multiple hidden onChange={e => { importFiles(e.target.files); e.target.value = ''; }} />
            <button onClick={() => exportKeys(bankKeys, `take5-${view}-bank${bank + 1}.syx`)}>Export bank</button>
            <button onClick={() => exportKeys(Object.keys(slots).filter(k => !isFactory(k)).sort((a, b) => { const [a1, a2] = parseKey(a), [b1, b2] = parseKey(b); return a1 - b1 || a2 - b2; }), 'take5-user-all.syx')}>Export all user</button>
          </div>
          <div className="write-box">
            <button className="primary" disabled={!dirtyKeys.length || !!busy} onClick={() => writeSlots(dirtyKeys)}>
              Write {dirtyKeys.length} changed to synth
            </button>
            <button disabled={!dirtyKeys.length} onClick={() => setSlots(prev => { const n = { ...prev }; dirtyKeys.forEach(k => { if (n[k].original) n[k] = { ...n[k], data: n[k].original!.slice() }; else delete n[k]; }); return n; })}>
              Discard changes
            </button>
            <label className="check"><input type="checkbox" checked={backupOnWrite} onChange={e => setBackupOnWrite(e.target.checked)} /> Download backup of overwritten slots first</label>
          </div>
          </>
          {libTab === 'synth' && <p className="hint">Drag a preset onto another slot to <b>copy</b> it there. Hold <b>Alt/Option</b> while dropping to <b>swap</b>. Hover a bank number while dragging to switch banks. Nothing changes on the synth until you press Write.</p>}
        </aside>

        {/* ---------- Editor ---------- */}
        <main className="editor">
          <div className="toolbar">
            <div className="patch-id">
              <span className="slot-tag">{slots[selected] ? slotLabel(sb, sp) : 'Scratch'}</span>
              <input className="name-input" value={selName} maxLength={20}
                onChange={e => updateCurrent(d => setName(d, e.target.value))} />
              {isDirty(slots[selected]) && !isFactory(selected) && (
                <button className="small" onClick={() => writeSlots([selected])}>Write this slot</button>
              )}
            </div>
            <div className="rand">
              <label className="amount">Amount
                <input type="range" min={1} max={100} value={amount} onChange={e => setAmount(+e.target.value)} />
                <input type="number" min={1} max={100} value={amount} onChange={e => setAmount(Math.max(1, Math.min(100, +e.target.value || 1)))} />%
              </label>
              <button className="primary big" onClick={() => doRandomize()} title="Shortcut: R">🎲 Randomize</button>
              <button onClick={() => makeVariations(varCount)} title="Fill the slots after the selected one (this bank) with variations of this sound at the current amount">
                Fill with variations
              </button>
              <select value={varCount} onChange={e => setVarCount(+e.target.value)} title="How many variations">
                {[1, 2, 4, 7, 8, 15].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <button onClick={undo} title="Ctrl/Cmd+Z">Undo</button>
              <button onClick={redo} title="Ctrl/Cmd+Shift+Z">Redo</button>
              <button onClick={() => { if (current.original) { pushHistory(); updateCurrent(d => d.set(current.original!)); } }} disabled={!current.original}>Revert</button>
            </div>
            <div className="opts">
              <span className="seg">
                Click on a control:
                <button className={clickMode === 'random' ? 'on' : ''} onClick={() => setClickMode('random')}>randomizes</button>
                <button className={clickMode === 'edit' ? 'on' : ''} onClick={() => setClickMode('edit')}>edits</button>
              </span>
              <span className="seg">
                Locks:
                <button onClick={() => setLocked(new Set(PARAMS.map(p => p.id)))}>all</button>
                <button onClick={() => setLocked(new Set())}>none</button>
                <button onClick={() => setLocked(new Set(defaultLocks()))}>default</button>
                <span className="count">{locked.size} locked</span>
              </span>
              <span className="seg">
                Live audition:
                <select value={audition} onChange={e => { setAudition(e.target.value as typeof audition); lastSent.current = null; }}>
                  <option value="sysex">SysEx edit buffer</option>
                  <option value="nrpn">NRPN (front-panel params)</option>
                  <option value="off">Off</option>
                </select>
                <button onClick={readEditBuffer} disabled={!outId}>Grab synth’s current sound</button>
              </span>
            </div>
          </div>

          <Panel data={current.data} original={current.original} locked={locked} flashing={flashing} clickMode={clickMode}
            onSet={setParam} onRandomParam={randomOne} onToggleLock={toggleLock}
            onToggleSectionLock={toggleSectionLock} onRandomSection={(s, ids) => doRandomize(sectionIds(s, ids))}
            display={{
              slot: slots[selected] ? slotLabel(sb, sp) : 'SCRATCH',
              name: selName,
              bankChar: '123456789ABCDEFG'[bank],
              program: sb === wireBank ? sp : null,
              dirty: isDirty(slots[selected]) && !isFactory(selected),
              factory: view === 'factory',
            }}
            onSelectProgram={i => setSelected(key(wireBank, i))}
            onNextBank={() => setBank(b => (b + 1) % 16)}
            onToggleFactory={() => setView(v => (v === 'user' ? 'factory' : 'user'))}
            onWrite={() => { if (slots[selected] && !isFactory(selected)) writeSlots([selected]); else setStatus('Pick a user slot first (drag this sound onto one).'); }}
            onCompare={on => {
              if (!midi.hasOutput() || !current.original) return;
              try { midi.send(editBufferDump(on ? current.original : current.data)); } catch { /* ignore */ }
            }} />

          <MenuParams data={current.data} original={current.original} locked={locked} flashing={flashing} clickMode={clickMode}
            onSet={setParam} onRandomParam={randomOne} onToggleLock={toggleLock}
            onToggleSectionLock={toggleSectionLock} onRandomSection={(s, ids) => doRandomize(sectionIds(s, ids))} />

          <p className="legend">
            Drag a knob up/down or use the wheel (Shift = fine). {clickMode === 'random' ? 'Click a control to randomize just that one. ' : ''}
            Click a section title to randomize only that section. 🔒 skips a control when randomizing. A value in orange differs from the stored preset.
            Parameters marked * have unconfirmed byte positions.
          </p>
        </main>
      </div>
    </div>
  );
}

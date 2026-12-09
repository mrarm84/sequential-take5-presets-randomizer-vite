import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { pack, unpack, programDump, parseDump, splitSysex, editBufferDump, getName, setName, PROGRAM_BYTES } from '../src/take5/sysex';
import { PARAMS, getValue, setValue, initPatch } from '../src/take5/params';
import { randomizePatch } from '../src/take5/randomize';

describe('packing', () => {
  it('round-trips random bytes', () => {
    const d = new Uint8Array(PROGRAM_BYTES).map(() => Math.floor(Math.random() * 256));
    const p = pack(d);
    expect(p.length).toBe(4688);
    expect(p.every(b => b < 128)).toBe(true);
    expect(unpack(p)).toEqual(d);
  });
  it('builds frames of the documented size', () => {
    expect(programDump(3, 7, initPatch()).length).toBe(4695);
    expect(editBufferDump(initPatch()).length).toBe(4693);
  });
});

describe('real dump file', () => {
  const file = process.env.SYX ?? '/tmp/sample.syx';
  it.runIf(existsSync(file))('parses and re-encodes byte-identical', () => {
    const bytes = new Uint8Array(readFileSync(file));
    const msgs = splitSysex(bytes);
    expect(msgs.length).toBeGreaterThan(0);
    for (const m of msgs) {
      const r = parseDump(m)!;
      expect(r.kind).toBe('program');
      if (r.kind !== 'program') continue;
      expect(programDump(r.bank, r.program, r.data)).toEqual(m);
      for (const p of PARAMS) {
        const v = getValue(r.data, p);
        expect(v, `${p.id} in ${getName(r.data)}`).toBeGreaterThanOrEqual(p.min);
        expect(v, `${p.id} in ${getName(r.data)}`).toBeLessThanOrEqual(p.max);
      }
    }
  });
});

describe('params & randomizer', () => {
  it('no two params share a byte', () => {
    const used = new Map<number, string>();
    for (const p of PARAMS) for (const o of [p.offset, p.offset2].filter(x => x !== undefined) as number[]) {
      expect(used.get(o), `${p.id} overlaps ${used.get(o)} at ${o}`).toBeUndefined();
      used.set(o, p.id);
    }
  });
  it('respects locks, ranges and leaves the name alone', () => {
    const d = initPatch();
    setName(d, 'Keep Me');
    const locked = new Set(['filter.cutoff']);
    const before = getValue(d, PARAMS.find(p => p.id === 'filter.cutoff')!);
    for (let i = 0; i < 50; i++) randomizePatch(d, 1, locked);
    expect(getValue(d, PARAMS.find(p => p.id === 'filter.cutoff')!)).toBe(before);
    expect(getName(d)).toBe('Keep Me');
    for (const p of PARAMS) expect(getValue(d, p)).toBeLessThanOrEqual(p.max);
  });
  it('small amounts make small knob moves', () => {
    const d = initPatch();
    const p = PARAMS.find(x => x.id === 'filter.resonance')!;
    setValue(d, p, 100);
    randomizePatch(d, 0.05, new Set(), Math.random, [p]);
    expect(Math.abs(getValue(d, p) - 100)).toBeLessThanOrEqual(Math.ceil(0.05 * 255));
  });
});

import { TEMPLATES } from '../src/take5/templates';
describe('50 sounds', () => {
  it('has 50 valid, uniquely named sounds', () => {
    expect(TEMPLATES.length).toBe(50);
    expect(new Set(TEMPLATES.map(t => t.name)).size).toBe(50);
    for (const t of TEMPLATES) {
      const d = t.build();
      expect(getName(d)).toBe(t.name.slice(0, 20));
      for (const p of PARAMS) expect(getValue(d, p), `${t.name} ${p.id}`).toBeLessThanOrEqual(p.max);
      expect(programDump(0, 0, d).length).toBe(4695);
    }
  });
});
